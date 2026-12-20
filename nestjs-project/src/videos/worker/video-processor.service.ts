import { Injectable } from '@nestjs/common';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { VideoStorage } from '../storage/video-storage.service';
import { VideoErrorCode, VideoStatus } from '../video.constants';
import { VideosRepository } from '../videos.repository';
import {
  createThumbnail,
  inspectVideo,
  InvalidVideoError,
} from './video-media';

@Injectable()
export class VideoProcessor {
  constructor(
    private readonly videos: VideosRepository,
    private readonly storage: VideoStorage,
  ) {}

  async process(id: string): Promise<void> {
    const video = await this.videos.findProcessing(id);
    if (!video) return;

    const folder = await mkdtemp(join(tmpdir(), 'streamtube-video-'));
    const source = join(folder, 'original');
    try {
      const signal = AbortSignal.timeout(30 * 60 * 1000);
      const original = await this.storage.readOriginal(video.objectKey, signal);
      await pipeline(original, createWriteStream(source), { signal });
      const { durationMs, metadata, streamIndex } = await inspectVideo(
        source,
        video.contentType,
      );
      const thumbnail = await createThumbnail(source, streamIndex);
      const thumbnailKey = `thumbnails/${id}.jpg`;
      await this.storage.writeThumbnail(thumbnailKey, thumbnail);
      await this.videos.finishProcessing(id, {
        status: VideoStatus.Ready,
        durationMs: String(durationMs),
        metadata,
        thumbnailKey,
      });
    } catch (error) {
      if (!(error instanceof InvalidVideoError)) throw error;
      await this.videos.finishProcessing(id, {
        status: VideoStatus.Error,
        errorCode: VideoErrorCode.Invalid,
      });
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  }
}
