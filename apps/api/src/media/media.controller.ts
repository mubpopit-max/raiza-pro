import { Body, Controller, Param, ParseUUIDPipe, Post, Req, UseGuards, Get } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { Throttle } from '@nestjs/throttler';
import { CreateUploadDto } from './dto/create-upload.dto';
import { MediaService } from './media.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('uploads')
  createUpload(@Req() req: AuthenticatedRequest, @Body() dto: CreateUploadDto) {
    return this.media.createUpload(req.user.sub, dto);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post(':assetId/complete')
  completeUpload(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.media.completeUpload(req.user.sub, assetId);
  }

  @Get(':assetId/status')
  getStatus(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.media.getStatus(req.user.sub, assetId);
  }

  @Get(':assetId/read-url')
  getReadUrl(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.media.getReadUrl(req.user.sub, assetId);
  }
}
