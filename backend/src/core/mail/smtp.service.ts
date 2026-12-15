import { Injectable } from '@nestjs/common';
import net from 'node:net';
import tls from 'node:tls';

export interface SmtpConfig {
  host: string;
  port: number;
  user: string;
  pass: string;
  from: string;
}

export interface SendMailInput {
  to: string;
  subject: string;
  text: string;
  config?: Partial<SmtpConfig>;
}

function readSmtpReply(socket: net.Socket | tls.TLSSocket): Promise<{ code: number; line: string }> {
  return new Promise((resolve, reject) => {
    let buffer = '';
    const onData = (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split(/\r?\n/).filter(Boolean);
      const last = lines[lines.length - 1];
      if (last && /^\d{3}\s/.test(last)) {
        cleanup();
        resolve({ code: Number(last.slice(0, 3)), line: last });
      }
    };
    const onErr = (err: Error) => {
      cleanup();
      reject(err);
    };
    const onTimeout = () => {
      cleanup();
      reject(new Error('SMTP socket timeout'));
    };
    const cleanup = () => {
      socket.off('data', onData);
      socket.off('error', onErr);
      socket.off('timeout', onTimeout);
    };
    socket.on('data', onData);
    socket.once('error', onErr);
    socket.once('timeout', onTimeout);
  });
}

async function smtpCommand(
  socket: net.Socket | tls.TLSSocket,
  cmd: string,
  expectedCodes: number[],
): Promise<string> {
  socket.write(`${cmd}\r\n`);
  const reply = await readSmtpReply(socket);
  if (!expectedCodes.includes(reply.code)) {
    throw new Error(`SMTP error on "${cmd.split(' ')[0]}": ${reply.line}`);
  }
  return reply.line;
}

@Injectable()
export class SmtpService {
  resolveConfig(override?: Partial<SmtpConfig>): SmtpConfig {
    return {
      host: (override?.host ?? process.env.SMTP_HOST ?? '').trim(),
      port: Number(override?.port ?? process.env.SMTP_PORT ?? 587),
      user: (override?.user ?? process.env.SMTP_USER ?? '').trim(),
      pass: (override?.pass ?? process.env.SMTP_PASS ?? '').trim(),
      from: (override?.from ?? process.env.SMTP_FROM ?? 'orders@storevize.local').trim(),
    };
  }

  async sendMail(input: SendMailInput): Promise<{ sent: boolean; reason?: string }> {
    const cfg = this.resolveConfig(input.config);
    if (!cfg.host) {
      return { sent: false, reason: 'SMTP_HOST not configured' };
    }

    const useImplicitTls = cfg.port === 465;
    let socket: net.Socket | tls.TLSSocket = useImplicitTls
      ? tls.connect({ host: cfg.host, port: cfg.port, timeout: 8000 })
      : net.connect({ host: cfg.host, port: cfg.port, timeout: 8000 });

    try {
      const greeting = await readSmtpReply(socket);
      if (greeting.code !== 220) {
        throw new Error(`Unexpected SMTP greeting: ${greeting.line}`);
      }

      await smtpCommand(socket, 'EHLO storevize.local', [250]);

      if (!useImplicitTls && cfg.port === 587) {
        await smtpCommand(socket, 'STARTTLS', [220]);
        socket = await new Promise<tls.TLSSocket>((resolve, reject) => {
          const tlsSock = tls.connect({ socket, servername: cfg.host }, () => resolve(tlsSock));
          tlsSock.once('error', reject);
        });
        await smtpCommand(socket, 'EHLO storevize.local', [250]);
      }

      if (cfg.user && cfg.pass) {
        const authToken = Buffer.from(`\0${cfg.user}\0${cfg.pass}`, 'utf8').toString('base64');
        await smtpCommand(socket, `AUTH PLAIN ${authToken}`, [235]);
      }

      await smtpCommand(socket, `MAIL FROM:<${cfg.from}>`, [250]);
      await smtpCommand(socket, `RCPT TO:<${input.to}>`, [250, 251]);
      await smtpCommand(socket, 'DATA', [354]);

      const safeSubject = input.subject.replace(/[\r\n]+/g, ' ');
      const bodyLines = input.text.replace(/\r?\n\./g, '\r\n..').replace(/\r?\n/g, '\r\n');
      const message = [
        `From: StoreVize <${cfg.from}>`,
        `To: <${input.to}>`,
        `Subject: ${safeSubject}`,
        `Date: ${new Date().toUTCString()}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
        '',
        bodyLines,
        '.',
      ].join('\r\n');

      await smtpCommand(socket, message, [250]);
      await smtpCommand(socket, 'QUIT', [221]).catch(() => undefined);
      return { sent: true };
    } finally {
      socket.destroy();
    }
  }
}
