import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  refreshTokenSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
  type ForgotPasswordInput,
  type GoogleAuthInput,
  type LoginInput,
  type RefreshTokenInput,
  type RegisterInput,
  type ResetPasswordInput,
  type VerifyEmailInput,
} from '@fintrack/shared';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe';
import { AuthService } from './auth.service';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Registrasi akun pengguna baru' })
  register(
    @Body(new ZodValidationPipe(registerSchema)) body: RegisterInput,
    @Req() req: Request,
  ) {
    return this.authService.register(body, this.extractMeta(req));
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login dengan email dan password' })
  login(@Body(new ZodValidationPipe(loginSchema)) body: LoginInput, @Req() req: Request) {
    return this.authService.login(body, this.extractMeta(req));
  }

  @Public()
  @Post('google')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login atau daftar dengan Google OAuth ID token' })
  googleLogin(
    @Body(new ZodValidationPipe(googleAuthSchema)) body: GoogleAuthInput,
    @Req() req: Request,
  ) {
    return this.authService.googleLogin(body, this.extractMeta(req));
  }

  @Public()
  @Post('facebook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Login atau daftar dengan Facebook OAuth access token' })
  facebookLogin(
    @Body() body: { accessToken: string; deviceName?: string },
    @Req() req: Request,
  ) {
    return this.authService.facebookLogin(body, this.extractMeta(req));
  }

  @Public()
  @Get('providers')
  @ApiOperation({ summary: 'Status ketersediaan provider login (Google, Facebook, OTP, Biometrik)' })
  providersStatus() {
    return this.authService.getAuthProvidersStatus();
  }

  @Public()
  @Post('otp/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kirim kode OTP 6 digit ke email pengguna' })
  requestOtp(
    @Body() body: { email: string; purpose?: 'LOGIN' | 'REGISTER' },
    @Req() req: Request,
  ) {
    return this.authService.requestEmailOtp(body, this.extractMeta(req));
  }

  @Public()
  @Post('otp/verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verifikasi kode OTP 6 digit dan terbitkan sesi login' })
  verifyOtp(
    @Body() body: { email: string; code: string; deviceName?: string },
    @Req() req: Request,
  ) {
    return this.authService.verifyEmailOtp(body, this.extractMeta(req));
  }

  @Post('passkey/register-options')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Buat challenge pendaftaran biometrik WebAuthn Passkey' })
  passkeyRegisterOptions(@CurrentUser('id') userId: string) {
    return this.authService.createPasskeyRegisterOptions(userId);
  }

  @Post('passkey/register-verify')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verifikasi dan simpan Passkey biometrik perangkat' })
  passkeyRegisterVerify(
    @CurrentUser('id') userId: string,
    @Body()
    body: {
      challengeToken: string;
      credentialId: string;
      publicKeySpki: string;
      clientDataJSON: string;
      label?: string;
    },
    @Req() req: Request,
  ) {
    return this.authService.verifyPasskeyRegistration(userId, body, this.extractMeta(req));
  }

  @Get('passkey/list')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Daftar perangkat biometrik terdaftar milik pengguna' })
  passkeyList(@CurrentUser('id') userId: string) {
    return this.authService.listPasskeys(userId);
  }

  @Post('passkey/revoke')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cabut / hapus perangkat biometrik terdaftar' })
  passkeyRevoke(@CurrentUser('id') userId: string, @Body() body: { id: string }) {
    return this.authService.revokePasskey(userId, body.id);
  }

  @Public()
  @Post('passkey/login-options')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Buat challenge login biometrik WebAuthn Passkey' })
  passkeyLoginOptions(@Body() body: { email?: string }) {
    return this.authService.createPasskeyLoginOptions(body?.email);
  }

  @Public()
  @Post('passkey/login-verify')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verifikasi tanda tangan biometrik dan login' })
  passkeyLoginVerify(
    @Body()
    body: {
      challengeToken: string;
      credentialId: string;
      clientDataJSON: string;
      authenticatorData: string;
      signature: string;
      deviceName?: string;
    },
    @Req() req: Request,
  ) {
    return this.authService.verifyPasskeyLogin(body, this.extractMeta(req));
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotasi refresh token untuk memperoleh access token baru' })
  refresh(
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput,
    @Req() req: Request,
  ) {
    return this.authService.refresh(body, this.extractMeta(req));
  }

  @Post('logout')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout perangkat saat ini' })
  logout(
    @CurrentUser('id') userId: string,
    @Body(new ZodValidationPipe(refreshTokenSchema)) body: RefreshTokenInput,
    @Req() req: Request,
  ) {
    return this.authService.logout(userId, body, this.extractMeta(req));
  }

  @Post('logout-all')
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Logout dari semua perangkat aktif' })
  logoutAll(@CurrentUser('id') userId: string, @Req() req: Request) {
    return this.authService.logoutAll(userId, this.extractMeta(req));
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verifikasi alamat email pengguna' })
  verifyEmail(
    @Body(new ZodValidationPipe(verifyEmailSchema)) body: VerifyEmailInput,
    @Req() req: Request,
  ) {
    return this.authService.verifyEmail(body, this.extractMeta(req));
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Kirim permintaan reset password ke email' })
  forgotPassword(
    @Body(new ZodValidationPipe(forgotPasswordSchema)) body: ForgotPasswordInput,
    @Req() req: Request,
  ) {
    return this.authService.forgotPassword(body, this.extractMeta(req));
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Simpan password baru menggunakan token reset' })
  resetPassword(
    @Body(new ZodValidationPipe(resetPasswordSchema)) body: ResetPasswordInput,
    @Req() req: Request,
  ) {
    return this.authService.resetPassword(body, this.extractMeta(req));
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Ambil profil user yang sedang login' })
  me(@CurrentUser('id') userId: string) {
    return this.authService.getMe(userId);
  }

  private extractMeta(req: Request) {
    return {
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'],
    };
  }
}
