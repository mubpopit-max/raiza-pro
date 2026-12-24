import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { AdminAccessService } from './admin-access.service';

type AdminRequest = { user: { sub: string; role: string } };

@UseGuards(AccessTokenGuard)
@Controller('admin/access')
export class AdminAccessController {
  constructor(private readonly access: AdminAccessService) {}

  @Get('me')
  me(@Req() req: AdminRequest) {
    return this.access.me(req.user.sub, req.user.role);
  }

  @Get('staff')
  staff(@Req() req: AdminRequest) {
    return this.access.listStaff(req.user.sub, req.user.role);
  }

  @Post('staff')
  grant(@Req() req: AdminRequest, @Body() body: { email?: string; permissions?: string[] }) {
    return this.access.grantStaff(req.user.sub, req.user.role, body);
  }

  @Patch('staff/:id')
  update(@Req() req: AdminRequest, @Param('id') id: string, @Body() body: { permissions?: string[]; active?: boolean }) {
    return this.access.updateStaff(req.user.sub, req.user.role, id, body);
  }

  @Delete('staff/:id')
  revoke(@Req() req: AdminRequest, @Param('id') id: string) {
    return this.access.revokeStaff(req.user.sub, req.user.role, id);
  }
}
