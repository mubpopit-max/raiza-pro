import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, Res } from '@nestjs/common';
import { Response } from 'express';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokenDto } from './dto/token.dto';
import { EmailDto } from './dto/email.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';

type LoginRequest = { headers: { 'user-agent'?: string }; socket: { remoteAddress?: string } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto.token);
  }

  @Get('verify-email')
  verificationLanding(@Query('token') token: string, @Res() response: Response) {
    if (!token || token.length > 256) {
      return response.status(HttpStatus.BAD_REQUEST).type('html').send(
        '<!doctype html><html><meta charset="utf-8"><title>RAIZA PRO</title><body><h2>Invalid verification link</h2><p>افتح أحدث رسالة تحقق أُرسلت إليك.</p></body></html>',
      );
    }
    const safeToken = token.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return response.setHeader('Cache-Control', 'no-store').type('html').send(
      '<!doctype html><html lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RAIZA PRO</title><body style="font-family:Arial;background:#080d1c;color:#fff;display:grid;place-items:center;min-height:90vh"><main style="max-width:420px;padding:28px;text-align:center;background:#111a31;border-radius:18px"><h2>تفعيل حساب RAIZA PRO</h2><p>اضغط الزر أدناه لتأكيد بريدك الإلكتروني وتفعيل حسابك.</p><form method="post" action="/v1/auth/verify-email/confirm"><input type="hidden" name="token" value="' + safeToken + '"><button style="padding:14px 24px;border:0;border-radius:10px;background:#19d7ef;color:#06101e;font-weight:bold">تأكيد البريد وتفعيل الحساب</button></form></main></body></html>',
    );
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('verify-email/confirm')
  @HttpCode(HttpStatus.OK)
  async confirmEmailFromLink(@Body() dto: VerifyEmailDto, @Res() response: Response) {
    try {
      await this.auth.verifyEmail(dto.token);
      return response.type('html').send(
        '<!doctype html><html lang="ar"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>RAIZA PRO</title><body style="font-family:Arial;background:#080d1c;color:#fff;display:grid;place-items:center;min-height:90vh"><main style="padding:28px;text-align:center;background:#111a31;border-radius:18px"><h2 style="color:#19d7ef">تم تفعيل حسابك بنجاح</h2><p>يمكنك الآن فتح تطبيق RAIZA PRO وتسجيل الدخول.</p></main></body></html>',
      );
    } catch {
      return response.status(HttpStatus.BAD_REQUEST).type('html').send(
        '<!doctype html><html lang="ar"><meta charset="utf-8"><title>RAIZA PRO</title><body style="font-family:Arial;background:#080d1c;color:#fff;padding:32px"><h2>تعذر تفعيل الحساب</h2><p>قد يكون الرابط منتهياً أو سبق استخدامه. اطلب رابط تحقق جديداً.</p></body></html>',
      );
    }
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  resendVerification(@Body() dto: EmailDto) {
    return this.auth.resendVerification(dto.email);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('login')
  @HttpCode(HttpStatus.OK)
  login(@Body() dto: LoginDto, @Req() request: LoginRequest) {
    return this.auth.login(dto, { userAgent: request.headers['user-agent']?.slice(0, 500), ipAddress: request.socket.remoteAddress?.slice(0, 64) });
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  refresh(@Body() dto: TokenDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('request-password-reset')
  @HttpCode(HttpStatus.OK)
  requestPasswordReset(@Body() dto: EmailDto) {
    return this.auth.requestPasswordReset(dto.email);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto.token, dto.newPassword);
  }

  @Post('logout')
  @HttpCode(HttpStatus.OK)
  logout(@Body() dto: TokenDto) {
    return this.auth.logout(dto.refreshToken);
  }
}
