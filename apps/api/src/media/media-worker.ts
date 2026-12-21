import { PrismaClient, MediaJobStatus, MediaKind, MediaRenditionKind, MediaStatus } from '@prisma/client';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import ffmpegPath from 'ffmpeg-static';
import sharp from 'sharp';
import { createWriteStream } from 'fs';
import { mkdir, mkdtemp, readFile, readdir, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join, relative, sep } from 'path';
import { spawn } from 'child_process';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';

const prisma = new PrismaClient();
const bucket = process.env.S3_BUCKET ?? '';
const region = process.env.S3_REGION ?? 'us-east-1';
const endpoint = process.env.S3_ENDPOINT ?? '';
const credentials = {
  accessKeyId: process.env.S3_ACCESS_KEY ?? '',
  secretAccessKey: process.env.S3_SECRET_KEY ?? '',
};
const s3 = new S3Client({
  region,
  endpoint,
  credentials,
  forcePathStyle: process.env.S3_FORCE_PATH_STYLE !== 'false',
});

function assertConfig() {
  if (!bucket || !endpoint || !credentials.accessKeyId || !credentials.secretAccessKey) {
    throw new Error('Media worker requires S3_BUCKET, S3_ENDPOINT, S3_ACCESS_KEY and S3_SECRET_KEY');
  }
  if (!ffmpegPath) throw new Error('FFmpeg binary is unavailable');
}

async function run(binary: string, args: string[]) {
  await new Promise<void>((resolve, reject) => {
    const child = spawn(binary, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error((stderr.slice(-3000) || 'Media command failed') + ' (exit ' + code + ')'));
    });
  });
}

async function downloadObject(key: string, destination: string) {
  const result = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: key }));
  if (!result.Body) throw new Error('Source media object is empty');
  await pipeline(result.Body as Readable, createWriteStream(destination));
}

function contentType(path: string) {
  if (path.endsWith('.m3u8')) return 'application/vnd.apple.mpegurl';
  if (path.endsWith('.ts')) return 'video/mp2t';
  if (path.endsWith('.webp')) return 'image/webp';
  if (path.endsWith('.jpg') || path.endsWith('.jpeg')) return 'image/jpeg';
  if (path.endsWith('.mp4')) return 'video/mp4';
  return 'application/octet-stream';
}

async function uploadFile(localPath: string, storageKey: string) {
  const body = await readFile(localPath);
  await s3.send(new PutObjectCommand({
    Bucket: bucket,
    Key: storageKey,
    Body: body,
    ContentLength: body.byteLength,
    ContentType: contentType(localPath),
    CacheControl: 'private, max-age=3600',
  }));
}

async function walkFiles(directory: string): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  const output: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) output.push(...await walkFiles(path));
    else output.push(path);
  }
  return output;
}

async function processImage(asset: { id: string; storageKey: string }, input: string, work: string) {
  const metadata = await sharp(input).metadata();
  const preview = join(work, 'preview.webp');
  const thumbnail = join(work, 'thumbnail.webp');
  await sharp(input).rotate().resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).webp({ quality: 84 }).toFile(preview);
  await sharp(input).rotate().resize({ width: 480, height: 480, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toFile(thumbnail);
  const previewKey = asset.storageKey + '/renditions/preview.webp';
  const thumbnailKey = asset.storageKey + '/renditions/thumbnail.webp';
  await Promise.all([uploadFile(preview, previewKey), uploadFile(thumbnail, thumbnailKey)]);
  await prisma.mediaRendition.createMany({
    data: [
      { mediaAssetId: asset.id, kind: MediaRenditionKind.IMAGE_PREVIEW, name: 'preview', storageKey: previewKey, mimeType: 'image/webp', width: metadata.width ?? null, height: metadata.height ?? null },
      { mediaAssetId: asset.id, kind: MediaRenditionKind.THUMBNAIL, name: 'thumbnail', storageKey: thumbnailKey, mimeType: 'image/webp', width: metadata.width ? Math.min(metadata.width, 480) : null, height: metadata.height ? Math.min(metadata.height, 480) : null },
    ],
  });
  await prisma.mediaAsset.update({ where: { id: asset.id }, data: { width: metadata.width ?? null, height: metadata.height ?? null } });
}

async function probeVideo(input: string) {
  return new Promise<{ width: number; height: number; durationSeconds: number | null }>((resolve, reject) => {
    const child = spawn(ffmpegPath!, ['-hide_banner', '-i', input, '-frames:v', '1', '-f', 'null', '-']);
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code !== 0) {
        reject(new Error(stderr.slice(-3000) || 'FFmpeg could not inspect the video'));
        return;
      }
      const dimensions = stderr.match(/Video:.*?(\d{2,5})x(\d{2,5})/s);
      const duration = stderr.match(/Duration: (\d+):(\d+):([\d.]+)/);
      if (!dimensions) {
        reject(new Error('Video has no readable video stream'));
        return;
      }
      const durationSeconds = duration
        ? Number(duration[1]) * 3600 + Number(duration[2]) * 60 + Number(duration[3])
        : null;
      resolve({ width: Number(dimensions[1]), height: Number(dimensions[2]), durationSeconds });
    });
  });
}

async function processVideo(asset: { id: string; storageKey: string }, input: string, work: string) {
  const stream = await probeVideo(input);
  const sourceWidth = stream.width;
  const sourceHeight = stream.height;
  if (!sourceWidth || !sourceHeight) throw new Error('Video has no readable video stream');

  const thumbnail = join(work, 'thumbnail.jpg');
  await run(ffmpegPath!, ['-y', '-ss', '1', '-i', input, '-frames:v', '1', '-vf', 'scale=640:-2', '-q:v', '4', thumbnail]);

  if (sourceHeight < 144) throw new Error('Video resolution is too small to process');
  const heights = sourceHeight >= 720
    ? [360, 720]
    : sourceHeight >= 360
      ? [240, 360]
      : sourceHeight >= 240
        ? [144, 240]
        : [144];
  const renditionRows: Array<{
    mediaAssetId: string; kind: MediaRenditionKind; name: string; storageKey: string;
    mimeType: string; width: number; height: number; bitrate: number;
  }> = [];
  const masterLines = ['#EXTM3U', '#EXT-X-VERSION:3'];

  for (const height of heights) {
    const name = height + 'p';
    const directory = join(work, name);
    await mkdir(directory, { recursive: true });
    const playlist = join(directory, 'index.m3u8');
    const segmentPattern = join(directory, 'segment_%05d.ts');
    const bitrate = height >= 720 ? 2800000 : 900000;
    await run(ffmpegPath!, [
      '-y', '-i', input,
      '-vf', 'scale=-2:' + height + ':force_original_aspect_ratio=decrease',
      '-c:v', 'libx264', '-preset', 'veryfast', '-profile:v', 'main',
      '-b:v', String(bitrate), '-maxrate', String(Math.round(bitrate * 1.07)),
      '-bufsize', String(bitrate * 2), '-g', '48', '-keyint_min', '48', '-sc_threshold', '0',
      '-c:a', 'aac', '-b:a', '96k', '-ac', '2',
      '-f', 'hls', '-hls_time', '6', '-hls_playlist_type', 'vod',
      '-hls_segment_filename', segmentPattern, playlist,
    ]);
    const variantKey = asset.storageKey + '/hls/' + name + '/index.m3u8';
    const files = await walkFiles(directory);
    for (const file of files) {
      const relativePath = relative(work, file).split(sep).join('/');
      await uploadFile(file, asset.storageKey + '/hls/' + relativePath);
    }
    masterLines.push('#EXT-X-STREAM-INF:BANDWIDTH=' + (bitrate + 128000) + ',RESOLUTION=' + Math.round(sourceWidth * height / sourceHeight) + 'x' + height);
    masterLines.push(name + '/index.m3u8');
    renditionRows.push({
      mediaAssetId: asset.id, kind: MediaRenditionKind.HLS_VARIANT, name,
      storageKey: variantKey, mimeType: 'application/vnd.apple.mpegurl',
      width: Math.round(sourceWidth * height / sourceHeight), height, bitrate,
    });
  }

  const masterPath = join(work, 'master.m3u8');
  await import('fs/promises').then(({ writeFile }) => writeFile(masterPath, masterLines.join('\n') + '\n'));
  const masterKey = asset.storageKey + '/hls/master.m3u8';
  await uploadFile(masterPath, masterKey);
  await uploadFile(thumbnail, asset.storageKey + '/renditions/thumbnail.jpg');
  renditionRows.push({
    mediaAssetId: asset.id, kind: MediaRenditionKind.HLS_MASTER, name: 'master',
    storageKey: masterKey, mimeType: 'application/vnd.apple.mpegurl',
    width: sourceWidth, height: sourceHeight, bitrate: heights[heights.length - 1] >= 720 ? 2800000 : 900000,
  });
  renditionRows.push({
    mediaAssetId: asset.id, kind: MediaRenditionKind.THUMBNAIL, name: 'thumbnail',
    storageKey: asset.storageKey + '/renditions/thumbnail.jpg', mimeType: 'image/jpeg',
    width: Math.min(sourceWidth, 640), height: Math.min(sourceHeight, 640), bitrate: 0,
  });
  await prisma.mediaRendition.createMany({ data: renditionRows });
  const durationMs = stream.durationSeconds !== null ? Math.round(stream.durationSeconds * 1000) : null;
  await prisma.mediaAsset.update({
    where: { id: asset.id },
    data: { width: sourceWidth, height: sourceHeight, durationMs },
  });
}

async function processJob(jobId: string) {
  const job = await prisma.mediaProcessingJob.findUnique({
    where: { id: jobId },
    include: { mediaAsset: true },
  });
  if (!job) return;
  const work = await mkdtemp(join(tmpdir(), 'raiza-media-'));
  try {
    const input = join(work, 'source');
    await downloadObject(job.mediaAsset.storageKey, input);
    if (job.mediaAsset.kind === MediaKind.IMAGE) {
      await processImage(job.mediaAsset, input, work);
    } else {
      await processVideo(job.mediaAsset, input, work);
    }
    await prisma.mediaAsset.update({ where: { id: job.mediaAssetId }, data: { status: MediaStatus.READY } });
    await prisma.mediaProcessingJob.update({
      where: { id: job.id },
      data: { status: MediaJobStatus.COMPLETED, completedAt: new Date(), lockedAt: null, lastError: null },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown media processing failure';
    const terminalFailure = job.attempts >= 3;
    await prisma.mediaProcessingJob.update({
      where: { id: job.id },
      data: {
        status: terminalFailure ? MediaJobStatus.FAILED : MediaJobStatus.QUEUED,
        lastError: message.slice(0, 1000),
        lockedAt: null,
      },
    });
    if (terminalFailure) {
      await prisma.mediaAsset.update({ where: { id: job.mediaAssetId }, data: { status: MediaStatus.REJECTED } });
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function main() {
  assertConfig();
  process.stdout.write('RAIZA PRO media worker started\n');
  while (true) {
    const expiredLease = new Date(Date.now() - 15 * 60 * 1000);
    await prisma.mediaProcessingJob.updateMany({
      where: { status: MediaJobStatus.PROCESSING, lockedAt: { lt: expiredLease }, attempts: { lt: 3 } },
      data: { status: MediaJobStatus.QUEUED, lockedAt: null, lastError: 'Worker lease expired; job requeued' },
    });
    const abandoned = await prisma.mediaProcessingJob.findMany({
      where: { status: MediaJobStatus.PROCESSING, lockedAt: { lt: expiredLease }, attempts: { gte: 3 } },
      select: { id: true, mediaAssetId: true },
    });
    if (abandoned.length) {
      await prisma.mediaProcessingJob.updateMany({
        where: { id: { in: abandoned.map((job) => job.id) } },
        data: { status: MediaJobStatus.FAILED, lockedAt: null, lastError: 'Worker lease expired after maximum attempts' },
      });
      await prisma.mediaAsset.updateMany({
        where: { id: { in: abandoned.map((job) => job.mediaAssetId) } },
        data: { status: MediaStatus.REJECTED },
      });
    }
    const job = await prisma.mediaProcessingJob.findFirst({
      where: { status: MediaJobStatus.QUEUED },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!job) {
      await new Promise((resolve) => setTimeout(resolve, 2500));
      continue;
    }
    const claimed = await prisma.mediaProcessingJob.updateMany({
      where: { id: job.id, status: MediaJobStatus.QUEUED },
      data: { status: MediaJobStatus.PROCESSING, attempts: { increment: 1 }, lockedAt: new Date() },
    });
    if (claimed.count === 1) await processJob(job.id);
  }
}

if (require.main === module) {
  main().catch(async (error) => {
    process.stderr.write(String(error) + '\n');
    await prisma.$disconnect();
    process.exitCode = 1;
  });
}

export { processJob };
