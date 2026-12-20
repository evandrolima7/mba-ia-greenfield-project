import { Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type {
  CreateVideoDto,
  SignedVideoPartsDto,
} from './dto/video-upload.dto';
import type { Video } from './entities/video.entity';
import { VideoStorage } from './storage/video-storage.service';
import {
  partCount,
  partSize,
  PRESIGNED_URL_SECONDS,
  UPLOAD_SESSION_MS,
  VideoErrorCode,
  VideoStatus,
} from './video.constants';
import { VideoException } from './video.exception';
import { VideosRepository } from './videos.repository';

@Injectable()
export class VideosService {
  private readonly logger = new Logger(VideosService.name);

  constructor(
    private readonly repository: VideosRepository,
    private readonly storage: VideoStorage,
  ) {}

  async create(userId: string, input: CreateVideoDto): Promise<Video> {
    const channelId = await this.repository.channelId(userId, true);
    const id = randomUUID();
    const objectKey = `originals/${id}`;
    const uploadId = await this.storageCall(() =>
      this.storage.initiate(objectKey, input.contentType),
    );
    try {
      return await this.repository.create({
        id,
        channelId,
        title: input.title,
        contentType: input.contentType,
        sizeBytes: String(input.sizeBytes),
        status: VideoStatus.Draft,
        objectKey,
        uploadId,
        uploadExpiresAt: new Date(Date.now() + UPLOAD_SESSION_MS),
      });
    } catch (error) {
      await this.storage.abort(objectKey, uploadId).catch(() => {
        this.logger.warn(`Could not abort upload for ${id}`);
      });
      throw error;
    }
  }

  async get(userId: string, id: string): Promise<Video> {
    return this.repository.findOwned(
      id,
      await this.repository.channelId(userId),
    );
  }

  async mediaUrl(
    userId: string,
    id: string,
    delivery: 'stream' | 'download' | 'thumbnail',
  ): Promise<string> {
    const video = await this.get(userId, id);
    const key = delivery === 'thumbnail' ? video.thumbnailKey : video.objectKey;
    if (video.status !== VideoStatus.Ready || !key) {
      throw new VideoException('VIDEO_NOT_READY');
    }
    const extension = video.contentType === 'video/mp4' ? 'mp4' : 'webm';
    const filename =
      delivery === 'download' ? `${video.id}.${extension}` : undefined;
    return this.storageCall(() => this.storage.signRead(key, filename));
  }

  async signParts(
    userId: string,
    id: string,
    partNumbers: number[],
  ): Promise<SignedVideoPartsDto> {
    const video = await this.get(userId, id);
    const uploadId = video.uploadId;
    if (video.errorCode === VideoErrorCode.UploadExpired) {
      throw new VideoException('VIDEO_UPLOAD_EXPIRED');
    }
    if (video.status !== VideoStatus.Draft || !uploadId) {
      throw new VideoException('VIDEO_UPLOAD_CLOSED');
    }
    const secondsLeft = Math.floor(
      (video.uploadExpiresAt.getTime() - Date.now()) / 1000,
    );
    if (secondsLeft < 1) throw new VideoException('VIDEO_UPLOAD_EXPIRED');

    const size = Number(video.sizeBytes);
    if (partNumbers.some((number) => number > partCount(size))) {
      throw new VideoException('VIDEO_INVALID_PART');
    }

    const expiresIn = Math.min(PRESIGNED_URL_SECONDS, secondsLeft);
    const parts = await this.storageCall(() =>
      Promise.all(
        partNumbers.map(async (partNumber) => {
          const sizeBytes = partSize(size, partNumber);
          const url = await this.storage.signPart(
            video.objectKey,
            uploadId,
            partNumber,
            sizeBytes,
            expiresIn,
          );
          return { partNumber, sizeBytes, url };
        }),
      ),
    );
    return { parts };
  }

  async complete(userId: string, id: string): Promise<Video> {
    const channelId = await this.repository.channelId(userId);
    return this.repository.withUploadLock(id, channelId, async (video) => {
      if (video.errorCode === VideoErrorCode.UploadExpired) {
        throw new VideoException('VIDEO_UPLOAD_EXPIRED');
      }
      if (video.status !== VideoStatus.Draft) return;
      const size = Number(video.sizeBytes);
      await this.storageCall(async () => {
        if (await this.storage.hasOriginal(video.objectKey, size)) return;
        if (!video.uploadId || video.uploadExpiresAt.getTime() <= Date.now()) {
          throw new VideoException('VIDEO_UPLOAD_EXPIRED');
        }
        await this.storage.complete(video.objectKey, video.uploadId, size);
        if (!(await this.storage.hasOriginal(video.objectKey, size))) {
          throw new VideoException('VIDEO_UPLOAD_INCOMPLETE');
        }
      });
      return { status: VideoStatus.Processing, uploadId: null };
    });
  }

  private async storageCall<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof VideoException) throw error;
      this.logger.warn(
        `Object storage request failed: ${error instanceof Error ? error.name : 'unknown'}`,
      );
      throw new VideoException('VIDEO_STORAGE_UNAVAILABLE');
    }
  }
}
