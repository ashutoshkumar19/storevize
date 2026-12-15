import { BadRequestException, Injectable } from '@nestjs/common';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATABASE_CONFIG } from '../../config/backend.config';

const ALLOWED_IMAGE_MIME_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const ALLOWED_VIDEO_MIME_TYPES: Record<string, string> = {
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
};

const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024;
const MAX_VIDEO_UPLOAD_BYTES = 25 * 1024 * 1024;
const SAFE_SEGMENT = /^[a-zA-Z0-9._-]{1,120}$/;

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

@Injectable()
export class S3StorageService {
  private bucketEnsured = false;

  private isS3Configured(): boolean {
    return Boolean(process.env.S3_ENDPOINT && process.env.S3_ACCESS_KEY && process.env.S3_SECRET_KEY);
  }

  private getS3Config() {
    const endpoint = (process.env.S3_ENDPOINT || '').replace(/\/+$/, '');
    const bucket = (process.env.S3_BUCKET || 'storevize-media').trim();
    const accessKey = (process.env.S3_ACCESS_KEY || '').trim();
    const secretKey = (process.env.S3_SECRET_KEY || '').trim();
    const region = (process.env.S3_REGION || 'us-east-1').trim();
    return { endpoint, bucket, accessKey, secretKey, region };
  }

  private signS3Request(
    method: 'GET' | 'PUT' | 'HEAD',
    objectPath: string,
    payload: Buffer,
    contentType?: string,
  ): { url: string; headers: Record<string, string> } {
    const { endpoint, bucket, accessKey, secretKey, region } = this.getS3Config();
    const parsed = new URL(endpoint);
    const host = parsed.host;
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const payloadHash = sha256Hex(payload);

    const canonicalUri = objectPath ? `/${bucket}/${objectPath}` : `/${bucket}`;
    const headersMap: Record<string, string> = {
      host,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    };
    if (contentType) {
      headersMap['content-type'] = contentType;
    }

    const sortedKeys = Object.keys(headersMap).sort();
    const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersMap[k]}\n`).join('');
    const signedHeaders = sortedKeys.join(';');

    const canonicalRequest = [method, canonicalUri, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
    const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
    const stringToSign = ['AWS4-HMAC-SHA256', amzDate, credentialScope, sha256Hex(canonicalRequest)].join('\n');

    const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
    const kRegion = hmacSha256(kDate, region);
    const kService = hmacSha256(kRegion, 's3');
    const kSigning = hmacSha256(kService, 'aws4_request');
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

    const authorization = `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    return {
      url: `${endpoint}${canonicalUri}`,
      headers: {
        ...headersMap,
        Authorization: authorization,
      },
    };
  }

  private async ensureBucket(): Promise<void> {
    if (this.bucketEnsured || !this.isS3Configured()) return;
    try {
      const head = this.signS3Request('HEAD', '', Buffer.alloc(0));
      const headRes = await fetch(head.url, { method: 'HEAD', headers: head.headers, signal: AbortSignal.timeout(4000) });
      if (headRes.ok) {
        this.bucketEnsured = true;
        return;
      }
      const put = this.signS3Request('PUT', '', Buffer.alloc(0));
      const putRes = await fetch(put.url, { method: 'PUT', headers: put.headers, signal: AbortSignal.timeout(4000) });
      if (putRes.ok || putRes.status === 409) {
        this.bucketEnsured = true;
      }
    } catch {
      // ignore; upload will fall back to local disk if S3 is unreachable
    }
  }

  async uploadImage(params: {
    tenantId: string;
    storeId: string;
    filename: string;
    contentType: string;
    dataBase64: string;
  }): Promise<{ key: string; url: string; storage: 's3' | 'local-disk'; sizeBytes: number; mediaType: 'image' | 'video' }> {
    const normalizedType = (params.contentType || '').toLowerCase();
    const imageExt = ALLOWED_IMAGE_MIME_TYPES[normalizedType];
    const videoExt = ALLOWED_VIDEO_MIME_TYPES[normalizedType];
    const ext = imageExt || videoExt;
    const mediaType: 'image' | 'video' = videoExt ? 'video' : 'image';
    if (!ext) {
      throw new BadRequestException('Unsupported media type. Allowed images: PNG, JPEG, WebP, GIF. Allowed videos: MP4, WebM, MOV.');
    }

    const cleanBase64 = (params.dataBase64 || '').replace(/^data:[^;]+;base64,/, '').trim();
    if (!cleanBase64) {
      throw new BadRequestException('Media data is required.');
    }
    const buf = Buffer.from(cleanBase64, 'base64');
    const maxBytes = mediaType === 'video' ? MAX_VIDEO_UPLOAD_BYTES : MAX_IMAGE_UPLOAD_BYTES;
    if (buf.length === 0 || buf.length > maxBytes) {
      throw new BadRequestException(
        mediaType === 'video'
          ? 'Video must be between 1 byte and 25 MB.'
          : 'Image must be between 1 byte and 5 MB.',
      );
    }

    const safeBase = (params.filename || mediaType)
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-')
      .slice(0, 40) || 'asset';
    const fileId = `${safeBase}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
    const objectKey = `${params.tenantId}/${params.storeId}/${fileId}`;
    const publicUrl = `/api/v1/media/${params.tenantId}/${params.storeId}/${fileId}`;

    if (this.isS3Configured()) {
      try {
        await this.ensureBucket();
        const signed = this.signS3Request('PUT', objectKey, buf, params.contentType);
        const res = await fetch(signed.url, {
          method: 'PUT',
          headers: signed.headers,
          body: buf,
          signal: AbortSignal.timeout(15000),
        });
        if (res.ok) {
          return { key: objectKey, url: publicUrl, storage: 's3', sizeBytes: buf.length, mediaType };
        }
      } catch {
        // fall through to local disk
      }
    }

    const localDir = path.resolve(process.cwd(), DATABASE_CONFIG.DATA_DIR_NAME, 'media', params.tenantId, params.storeId);
    fs.mkdirSync(localDir, { recursive: true });
    fs.writeFileSync(path.join(localDir, fileId), buf);
    return { key: objectKey, url: publicUrl, storage: 'local-disk', sizeBytes: buf.length, mediaType };
  }

  async readImage(tenantId: string, storeId: string, filename: string): Promise<{ buffer: Buffer; contentType: string } | null> {
    if (!SAFE_SEGMENT.test(tenantId) || !SAFE_SEGMENT.test(storeId) || !SAFE_SEGMENT.test(filename)) {
      return null;
    }
    const ext = path.extname(filename).toLowerCase().replace('.', '');
    const contentType =
      ext === 'png'
        ? 'image/png'
        : ext === 'webp'
          ? 'image/webp'
          : ext === 'gif'
            ? 'image/gif'
            : ext === 'mp4'
              ? 'video/mp4'
              : ext === 'webm'
                ? 'video/webm'
                : ext === 'mov'
                  ? 'video/quicktime'
                  : 'image/jpeg';

    if (this.isS3Configured()) {
      try {
        const objectKey = `${tenantId}/${storeId}/${filename}`;
        const signed = this.signS3Request('GET', objectKey, Buffer.alloc(0));
        const res = await fetch(signed.url, {
          method: 'GET',
          headers: signed.headers,
          signal: AbortSignal.timeout(5000),
        });
        if (res.ok) {
          const arr = await res.arrayBuffer();
          return { buffer: Buffer.from(arr), contentType: res.headers.get('content-type') || contentType };
        }
      } catch {
        // fall through to local disk
      }
    }

    const localPath = path.resolve(process.cwd(), DATABASE_CONFIG.DATA_DIR_NAME, 'media', tenantId, storeId, filename);
    if (fs.existsSync(localPath)) {
      return { buffer: fs.readFileSync(localPath), contentType };
    }
    return null;
  }
}
