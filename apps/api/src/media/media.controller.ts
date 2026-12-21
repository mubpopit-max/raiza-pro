import { Body, Controller, Param, ParseUUIDPipe, Post, Req, UseGuards, Get, Res } from '@nestjs/common';
import { Response } from 'express';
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

  @Get(':assetId/playback')
  getPlayback(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.media.getPlayback(req.user.sub, assetId);
  }

  @Get(':assetId/hls/master.m3u8')
  async getHlsMaster(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string, @Res() response: Response) {
    const playlist = await this.media.getHlsMaster(req.user.sub, assetId);
    response.status(200).setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(playlist);
  }

  @Get(':assetId/hls/:variant/index.m3u8')
  async getHlsVariant(
    @Req() req: AuthenticatedRequest,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Param('variant') variant: string,
    @Res() response: Response,
  ) {
    const playlist = await this.media.getHlsVariant(req.user.sub, assetId, variant);
    response.status(200).setHeader('Content-Type', 'application/vnd.apple.mpegurl');
    response.setHeader('Cache-Control', 'private, no-store');
    response.send(playlist);
  }

  @Get(':assetId/hls/:variant/:segment')
  async getHlsSegment(
    @Req() req: AuthenticatedRequest,
    @Param('assetId', ParseUUIDPipe) assetId: string,
    @Param('variant') variant: string,
    @Param('segment') segment: string,
    @Res() response: Response,
  ) {
    const stream = await this.media.getHlsSegment(req.user.sub, assetId, variant, segment);
    response.status(200).setHeader('Content-Type', 'video/mp2t');
    response.setHeader('Cache-Control', 'private, max-age=300');
    stream.on('error', () => response.destroy());
    stream.pipe(response);
  }

  @Get(':assetId/read-url')
  getReadUrl(@Req() req: AuthenticatedRequest, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.media.getReadUrl(req.user.sub, assetId);
  }
}
