import { CanActivate, ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import type { MerchantUser } from '../../../../shared/types';
import { AuthService } from '../../modules/auth/auth.service';

export interface AuthedRequest extends Request {
  merchantUser?: MerchantUser;
}

@Injectable()
export class MerchantAuthGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.authService.resolveUserFromHeaderAsync(req.headers.authorization);
    if (!user) {
      throw new UnauthorizedException('Authentication required. Please sign in to your merchant account.');
    }
    req.merchantUser = user;
    return true;
  }
}

@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const user = await this.authService.resolveUserFromHeaderAsync(req.headers.authorization);
    if (!user) {
      throw new UnauthorizedException('Authentication required.');
    }
    if (user.platformRole !== 'super_admin') {
      throw new ForbiddenException('Platform super-admin privileges required.');
    }
    req.merchantUser = user;
    return true;
  }
}
