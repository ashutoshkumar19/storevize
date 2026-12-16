import { Body, Controller, Get, Inject, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { MerchantAuthGuard, type AuthedRequest } from '../../common/guards/auth.guard';
import { getEnvironmentMode } from '../../core/security/runtime-secret';
import type { DemoLoginDto, InviteTeamMemberDto, PasswordResetDto } from '../../dto/auth.dto';
import { AuthService } from './auth.service';

@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly authService: AuthService) {}

  @Get('mode')
  getEnvironmentMode() {
    const mode = getEnvironmentMode();
    return { mode, demoLoginEnabled: mode === 'sandbox' };
  }

  @Post('register')
  register(@Body() body: unknown) {
    return this.authService.registerMerchant(body);
  }

  @Post('login')
  login(@Body() body: unknown) {
    return this.authService.login(body);
  }

  @Post('demo')
  demoLogin(@Body() body: DemoLoginDto = {}) {
    return this.authService.demoLogin(body);
  }

  @Post('password-reset')
  requestPasswordReset(@Body() body: PasswordResetDto) {
    return this.authService.requestPasswordReset(body);
  }

  @Post('password-reset/confirm')
  confirmPasswordReset(@Body() body: { token?: string; newPassword?: string }) {
    return this.authService.confirmPasswordReset(body);
  }

  @Post('verify-email')
  verifyEmail(@Body() body: { token?: string }) {
    return this.authService.verifyEmail(body);
  }

  @UseGuards(MerchantAuthGuard)
  @Post('logout')
  logout(@Req() req: AuthedRequest) {
    this.authService.revokeToken(req.headers.authorization);
    return { ok: true, message: 'Session signed out and token revoked.' };
  }

  @UseGuards(MerchantAuthGuard)
  @Get('me')
  me(@Req() req: AuthedRequest) {
    return this.authService.getProfile(req.merchantUser!);
  }

  @UseGuards(MerchantAuthGuard)
  @Post('stores')
  createStore(@Req() req: AuthedRequest, @Body() body: unknown) {
    return this.authService.createStore(req.merchantUser!, body);
  }

  @UseGuards(MerchantAuthGuard)
  @Patch('stores/:storeId')
  updateStore(@Req() req: AuthedRequest, @Param('storeId') storeId: string, @Body() body: unknown) {
    return this.authService.updateStore(req.merchantUser!, storeId, body);
  }

  @UseGuards(MerchantAuthGuard)
  @Patch('stores/:storeId/environment')
  switchStoreEnvironment(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: { mode?: string },
  ) {
    return this.authService.switchStoreEnvironment(req.merchantUser!, storeId, body);
  }

  @UseGuards(MerchantAuthGuard)
  @Post('stores/:storeId/invite')
  inviteTeamMember(
    @Req() req: AuthedRequest,
    @Param('storeId') storeId: string,
    @Body() body: InviteTeamMemberDto,
  ) {
    return this.authService.inviteTeamMember(req.merchantUser!, storeId, body);
  }

  @UseGuards(MerchantAuthGuard)
  @Patch('currencies')
  updateCurrencies(
    @Req() req: AuthedRequest,
    @Body() body: { rates?: Array<{ code: string; rateFromBase: number; symbol?: string; name?: string }> },
  ) {
    return this.authService.updateCurrencies(req.merchantUser!, body);
  }
}
