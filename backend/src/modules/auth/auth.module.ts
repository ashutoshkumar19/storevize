import { Global, Module } from '@nestjs/common';
import { MerchantAuthGuard, PlatformAdminGuard } from '../../common/guards/auth.guard';
import { AuthController } from './auth.controller';
import { AuthRepository } from './auth.repository';
import { AuthService } from './auth.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [AuthRepository, AuthService, MerchantAuthGuard, PlatformAdminGuard],
  exports: [AuthRepository, AuthService, MerchantAuthGuard, PlatformAdminGuard],
})
export class AuthModule {}
