import { DeleteObjectsCommand } from '@aws-sdk/client-s3';
import { ValidationPipe } from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { promisify } from 'node:util';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { Channel } from '../src/channels/entities/channel.entity';
import { DomainExceptionFilter } from '../src/common/filters/domain-exception.filter';
import { ValidationExceptionFilter } from '../src/common/filters/validation-exception.filter';
import videoConfig from '../src/config/video.config';
import { User } from '../src/users/entities/user.entity';
import type { VideoResponseDto } from '../src/videos/dto/video-response.dto';
import type { SignedVideoPartsDto } from '../src/videos/dto/video-upload.dto';
import { Video } from '../src/videos/entities/video.entity';
import { createS3Client } from '../src/videos/storage/s3-client';
import { VideoStorage } from '../src/videos/storage/video-storage.service';
import {
  MAX_VIDEO_SIZE,
  VIDEO_PART_SIZE,
  VideoErrorCode,
  VideoStatus,
} from '../src/videos/video.constants';

describe('Videos API and Compose worker', () => {
  let app: INestApplication;
  let server: Server;
  let db: DataSource;
  let owner: string;
  let other: string;
  const users: User[] = [];
  const config = videoConfig();
  const s3 = createS3Client(config);
  const publicEndpoint = process.env.VIDEO_STORAGE_PUBLIC_ENDPOINT;

  async function userToken(): Promise<string> {
    const email = `${randomUUID()}@test.example`;
    const user = await db
      .getRepository(User)
      .save({ email, password: 'unused', is_confirmed: true });
    users.push(user);
    const nickname = randomUUID();
    await db
      .getRepository(Channel)
      .save({ name: nickname, nickname, user_id: user.id });
    return app.get(JwtService).sign({ sub: user.id, email });
  }

  beforeAll(async () => {
    process.env.VIDEO_STORAGE_PUBLIC_ENDPOINT = config.endpoint;
    const testing = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = testing.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(
      new DomainExceptionFilter(),
      new ValidationExceptionFilter(),
    );
    await app.init();
    server = app.getHttpServer() as Server;
    db = app.get(DataSource);
    owner = await userToken();
    other = await userToken();
  });

  afterAll(async () => {
    try {
      for (const user of users) {
        const channel = await db
          .getRepository(Channel)
          .findOneBy({ user_id: user.id });
        if (channel) {
          const videos = await db
            .getRepository(Video)
            .findBy({ channelId: channel.id });
          for (const video of videos) {
            if (video.uploadId)
              await app
                .get(VideoStorage)
                .abort(video.objectKey, video.uploadId);
            await s3.send(
              new DeleteObjectsCommand({
                Bucket: config.bucket,
                Delete: {
                  Objects: [
                    { Key: video.objectKey },
                    { Key: `thumbnails/${video.id}.jpg` },
                  ],
                },
              }),
            );
            await db.getRepository(Video).delete(video.id);
          }
          await db.getRepository(Channel).delete(channel.id);
        }
        await db.getRepository(User).delete(user.id);
      }
    } finally {
      s3.destroy();
      await app?.close();
      if (publicEndpoint === undefined)
        delete process.env.VIDEO_STORAGE_PUBLIC_ENDPOINT;
      else process.env.VIDEO_STORAGE_PUBLIC_ENDPOINT = publicEndpoint;
    }
  });

  const metadata = (sizeBytes: number) => ({
    title: 'Synthetic video',
    contentType: 'video/mp4',
    sizeBytes,
  });

  async function register(sizeBytes: number): Promise<VideoResponseDto> {
    const result = await request(server)
      .post('/videos')
      .auth(owner, { type: 'bearer' })
      .send(metadata(sizeBytes))
      .expect(201);
    return result.body as VideoResponseDto;
  }

  async function upload(
    id: string,
    contents: Uint8Array<ArrayBuffer>,
  ): Promise<void> {
    const result = await request(server)
      .post(`/videos/${id}/upload/parts`)
      .auth(owner, { type: 'bearer' })
      .send({ partNumbers: [1] })
      .expect(200);
    const {
      parts: [part],
    } = result.body as SignedVideoPartsDto;
    const stored = await fetch(part.url, { method: 'PUT', body: contents });
    expect(stored.status).toBe(200);
    await stored.body?.cancel();
    await request(server)
      .post(`/videos/${id}/upload/complete`)
      .auth(owner, { type: 'bearer' })
      .expect(200);
  }

  async function terminal(id: string, timeoutMs = 25_000): Promise<Video> {
    const deadline = Date.now() + timeoutMs;
    do {
      const video = await db.getRepository(Video).findOneByOrFail({ id });
      if (
        video.status === VideoStatus.Ready ||
        video.status === VideoStatus.Error
      )
        return video;
      await setTimeout(250);
    } while (Date.now() < deadline);
    throw new Error(`Worker did not finish video ${id}`);
  }

  async function sample(): Promise<Buffer> {
    const dir = await mkdtemp(join(tmpdir(), 'streamtube-e2e-'));
    try {
      const path = join(dir, 'sample.mp4');
      await promisify(execFile)('ffmpeg', [
        '-v',
        'error',
        '-f',
        'lavfi',
        '-i',
        'color=blue:s=64x48:d=1',
        '-c:v',
        'libx264',
        '-threads',
        '1',
        '-pix_fmt',
        'yuv420p',
        '-movflags',
        '+faststart',
        path,
      ]);
      return await readFile(path);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  it('checks the upload limit, authentication and ownership', async () => {
    await request(server).post('/videos').send(metadata(1)).expect(401);
    await request(server)
      .post('/videos')
      .auth(owner, { type: 'bearer' })
      .send(metadata(MAX_VIDEO_SIZE + 1))
      .expect(400);
    const video = await register(MAX_VIDEO_SIZE);
    expect(video.upload?.partCount).toBe(160);
    expect(video.status).toBe(VideoStatus.Draft);
    await request(server)
      .get(`/videos/${video.id}`)
      .auth(other, { type: 'bearer' })
      .expect(404);
    await request(server)
      .post(`/videos/${video.id}/upload/parts`)
      .auth(other, { type: 'bearer' })
      .send({ partNumbers: [160] })
      .expect(404);
    await request(server)
      .post(`/videos/${video.id}/upload/complete`)
      .auth(other, { type: 'bearer' })
      .expect(404);
    await request(server)
      .get(`/videos/${video.id}/stream`)
      .auth(owner, { type: 'bearer' })
      .expect(409);
  });

  it('processes a video and delivers a Range, the original, and a JPEG', async () => {
    const contents = await sample();
    const video = await register(contents.length);
    await upload(video.id, Uint8Array.from(contents));
    const processed = await terminal(video.id);
    expect(processed.status).toBe(VideoStatus.Ready);
    expect(Number(processed.durationMs)).toBeGreaterThan(0);
    expect(processed.metadata).toMatchObject({
      videoCodec: 'h264',
      width: 64,
      height: 48,
    });

    const resource = `/videos/${video.id}`;
    const details = await request(server)
      .get(resource)
      .auth(owner, { type: 'bearer' })
      .expect(200);
    expect((details.body as VideoResponseDto).status).toBe(VideoStatus.Ready);
    await request(server)
      .get(`${resource}/download`)
      .auth(other, { type: 'bearer' })
      .expect(404);

    const streamUrl = await request(server)
      .get(`${resource}/stream`)
      .auth(owner, { type: 'bearer' })
      .set('Range', 'bytes=0-31')
      .expect(307);
    const range = await fetch(streamUrl.get('Location')!, {
      headers: { Range: 'bytes=0-31' },
    });
    expect(range.status).toBe(206);
    expect(range.headers.get('content-range')).toBe(
      `bytes 0-31/${contents.length}`,
    );
    expect(Buffer.from(await range.arrayBuffer())).toEqual(
      contents.subarray(0, 32),
    );

    const downloadUrl = await request(server)
      .get(`${resource}/download`)
      .auth(owner, { type: 'bearer' })
      .expect(307);
    const download = await fetch(downloadUrl.get('Location')!);
    expect(download.status).toBe(200);
    expect(download.headers.get('content-disposition')).toBe(
      `attachment; filename="${video.id}.mp4"`,
    );
    expect(Buffer.from(await download.arrayBuffer())).toEqual(contents);

    const thumbnailUrl = await request(server)
      .get(`${resource}/thumbnail`)
      .auth(owner, { type: 'bearer' })
      .expect(307);
    const thumbnail = await fetch(thumbnailUrl.get('Location')!);
    expect(thumbnail.status).toBe(200);
    expect(thumbnail.headers.get('content-type')).toContain('image/jpeg');
    expect(Buffer.from(await thumbnail.arrayBuffer()).subarray(0, 2)).toEqual(
      Buffer.from([0xff, 0xd8]),
    );
  }, 40_000);

  it('persists the error state for invalid media', async () => {
    const video = await register(3);
    await upload(video.id, Uint8Array.of(1, 2, 3));
    expect(await terminal(video.id)).toMatchObject({
      status: VideoStatus.Error,
      errorCode: VideoErrorCode.Invalid,
      thumbnailKey: null,
    });
  }, 40_000);

  const testLargeVideo =
    process.env.STREAMTUBE_TEST_10_GIB === '1' ? it : it.skip;

  testLargeVideo(
    'transfers and processes a complete 10 GiB MP4',
    async () => {
      const contents = await sample();
      const first = new Uint8Array(VIDEO_PART_SIZE);
      first.set(contents);
      // A top-level MP4 free box pads the valid sample without allocating 10 GiB of RAM.
      const free = new DataView(first.buffer, contents.length, 16);
      free.setUint32(0, 1);
      first.set(Buffer.from('free'), contents.length + 4);
      free.setBigUint64(8, BigInt(MAX_VIDEO_SIZE - contents.length));
      const padding = new Uint8Array(VIDEO_PART_SIZE);

      const video = await register(MAX_VIDEO_SIZE);
      const partNumbers = Array.from({ length: 160 }, (_, index) => index + 1);
      const urls = await request(server)
        .post(`/videos/${video.id}/upload/parts`)
        .auth(owner, { type: 'bearer' })
        .send({ partNumbers })
        .expect(200);
      const { parts } = urls.body as SignedVideoPartsDto;
      expect(parts).toHaveLength(partNumbers.length);
      for (let index = 0; index < parts.length; index += 4) {
        await Promise.all(
          parts.slice(index, index + 4).map(async ({ url, partNumber }) => {
            const response = await fetch(url, {
              method: 'PUT',
              body: partNumber === 1 ? first : padding,
              signal: AbortSignal.timeout(120_000),
            });
            expect(response.status).toBe(200);
            await response.body?.cancel();
          }),
        );
      }

      await request(server)
        .post(`/videos/${video.id}/upload/complete`)
        .auth(owner, { type: 'bearer' })
        .expect(200);
      expect((await terminal(video.id, 480_000)).status).toBe(
        VideoStatus.Ready,
      );

      const stream = await request(server)
        .get(`/videos/${video.id}/stream`)
        .auth(owner, { type: 'bearer' })
        .expect(307);
      const response = await fetch(stream.get('Location')!, {
        headers: { Range: 'bytes=-64' },
      });
      expect(response.status).toBe(206);
      expect(response.headers.get('content-range')).toBe(
        `bytes ${MAX_VIDEO_SIZE - 64}-${MAX_VIDEO_SIZE - 1}/${MAX_VIDEO_SIZE}`,
      );
      expect((await response.arrayBuffer()).byteLength).toBe(64);
    },
    900_000,
  );
});
