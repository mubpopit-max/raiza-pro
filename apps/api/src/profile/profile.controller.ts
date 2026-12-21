import { Body, Controller, Delete, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AuthService } from '../auth/auth.service';
import { ChangePasswordDto } from '../auth/dto/change-password.dto';
import { UpdateProfileDto } from '../auth/dto/update-profile.dto';

type AuthenticatedRequest = { user: { sub: string } };

@Controller('me')
@UseGuards(AccessTokenGuard)
export class ProfileController {
  constructor(private readonly auth: AuthService) {}

  @Get('sessions')
  async getSessions(@Req() request: AuthenticatedRequest) {
    return { items: await this.auth.getSessions(request.user.sub) };
  }

  @Delete('sessions/:sessionId')
  revokeSession(@Req() request: AuthenticatedRequest, @Param('sessionId') sessionId: string) {
    return this.auth.revokeSession(request.user.sub, sessionId);
  }

  @Get()
  getProfile(@Req() request: AuthenticatedRequest) {
    return this.auth.getProfile(request.user.sub);
  }

  @Patch()
  updateProfile(@Req() request: AuthenticatedRequest, @Body() dto: UpdateProfileDto) {
    return this.auth.updateProfile(request.user.sub, dto);
  }

  @Patch('password')
  changePassword(@Req() request: AuthenticatedRequest, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(request.user.sub, dto.currentPassword, dto.newPassword);
  }
}
