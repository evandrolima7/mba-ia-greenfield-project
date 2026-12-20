import { DeleteObjectCommand } from '@aws-sdk/client-s3';
import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { Channel } from '../channels/entities/channel.entity';
import videoConfig from '../config/video.config';
import { createTestDataSource } from '../test/create-test-data-source';
import { User } from '../users/entities/user.entity';
import { Video } from './entities/video.entity';
import { createS3Client } from './storage/s3-client';
import { VideoStorage } from './storage/video-storage.service';
import {
  MAX_VIDEO_SIZE,
  VIDEO_PART_SIZE,
  VideoStatus,
} from './video.constants';
import { VideosRepository } from './videos.repository';
import { VideosService } from './videos.service';

describe('Video upload (PostgreSQL and MinIO)', () => {
  const config = videoConfig();
  const client = createS3Client(config);
  const storage = new VideoStorage({
    ...config,
    publicEndpoint: config.endpoint,
  });
  let db: DataSource;
  let owner: User;
  let other: User;
  let service: VideosService;
  const videos: Video[] = [];

  async function createOwner(): Promise<User> {
    const user = await db.getRepository(User).save({
      email: `${randomUUID()}@test.example`,
      password: 'unused',
      is_confirmed: true,
    });
    const nickname = randomUUID();
    await db
      .getRepository(Channel)
      .save({ name: nickname, nickname, user_id: user.id });
    return user;
  }

  beforeAll(async () => {
    db = await createTestDataSource([Video, User, Channel], {
      synchronize: false,
    }).initialize();
    service = new VideosService(
      new VideosRepository(
        db,
        db.getRepository(Video),
        db.getRepository(Channel),
      ),
      storage,
    );
    owner = await createOwner();
    other = await createOwner();
  });

  afterAll(async () => {
    try {
      for (const video of videos) {
        if (video.uploadId)
          await storage.abort(video.objectKey, video.uploadId);
        await client.send(
          new DeleteObjectCommand({
            Bucket: config.bucket,
            Key: video.objectKey,
          }),
        );
        await db.getRepository(Video).delete(video.id);
      }
      for (const user of [owner, other]) {
        if (!user) continue;
        await db.getRepository(Channel).delete({ user_id: user.id });
        await db.getRepository(User).delete(user.id);
      }
    } finally {
      storage.onApplicationShutdown();
      client.destroy();
      if (db?.isInitialized) await db.destroy();
    }
  });

  async function createVideo(sizeBytes: number): Promise<Video> {
    const video = await service.create(owner.id, {
      title: 'Integration',
      contentType: 'video/mp4',
      sizeBytes,
    });
    videos.push(video);
    return video;
  }

  it('registers a draft, checks ownership and completes a real multipart idempotently', async () => {
    const payloads = [new Uint8Array(VIDEO_PART_SIZE), Uint8Array.of(1, 2, 3)];
    const size = VIDEO_PART_SIZE + 3;
    const video = await createVideo(size);
    expect((await service.get(owner.id, video.id)).status).toBe(
      VideoStatus.Draft,
    );
    await expect(service.get(other.id, video.id)).rejects.toMatchObject({
      errorCode: 'VIDEO_NOT_FOUND',
    });
    await expect(service.complete(owner.id, video.id)).rejects.toMatchObject({
      errorCode: 'VIDEO_UPLOAD_INCOMPLETE',
    });

    const { parts } = await service.signParts(owner.id, video.id, [1, 2]);
    for (const [index, part] of parts.entries()) {
      expect(
        new URL(part.url).searchParams.get('X-Amz-SignedHeaders'),
      ).toContain('content-length');
      const uploaded = await fetch(part.url, {
        method: 'PUT',
        body: payloads[index],
      });
      expect(uploaded.status).toBe(200);
      await uploaded.body?.cancel();
    }

    const results = await Promise.all([
      service.complete(owner.id, video.id),
      service.complete(owner.id, video.id),
    ]);
    expect(results.map(({ id, uploadId }) => ({ id, uploadId }))).toEqual([
      { id: video.id, uploadId: null },
      { id: video.id, uploadId: null },
    ]);
    expect(await storage.hasOriginal(video.objectKey, size)).toBe(true);
  }, 30_000);

  it('recovers a storage completion before the database transition', async () => {
    const video = await createVideo(1);
    const {
      parts: [part],
    } = await service.signParts(owner.id, video.id, [1]);
    const response = await fetch(part.url, {
      method: 'PUT',
      body: Uint8Array.of(7),
    });
    expect(response.status).toBe(200);
    await response.body?.cancel();

    await storage.complete(video.objectKey, video.uploadId!, 1);
    expect((await service.get(owner.id, video.id)).status).toBe(
      VideoStatus.Draft,
    );
    expect((await service.complete(owner.id, video.id)).status).toBe(
      VideoStatus.Processing,
    );
  });

  it('reserves all 160 parts for a video at the upload ceiling', async () => {
    const video = await createVideo(MAX_VIDEO_SIZE);
    const sequence = Array.from({ length: 160 }, (_, index) => index + 1);
    const { parts } = await service.signParts(owner.id, video.id, sequence);
    expect(parts.map((part) => part.partNumber)).toEqual(sequence);
    expect(parts.every((part) => part.sizeBytes === VIDEO_PART_SIZE)).toBe(
      true,
    );
  });
});
