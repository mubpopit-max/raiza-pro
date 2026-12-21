import { Body, Controller, Param, ParseUUIDPipe, Post, Req, UseGuards, Get } from '@nestjs/common';
import { AccessTokenGuard } from '../auth/access-token.guard';
import { CreateUploadDto } from './dto/create-upload.dto';
import { MediaService } from './media.service';

type AuthenticatedRequest = { user: { sub: string } };

@UseGuards(AccessTokenGuard)
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('uploads')
  createUpload(@Req() req: AuthenticatedRequest, @Body() dto: CreateUploadDto) {
    return this.media.createUpload(req.user.sub, dto);
  }

  @Post(':assetId/complete')
  completeUpload(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.media.completeUpload(req.user.sub, assetId);
  }

  @Get(':assetId/read-url')
  getReadUrl(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.media.getReadUrl(req.user.sub, assetId);
  }
}
