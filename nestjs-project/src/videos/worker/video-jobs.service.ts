import { Inject, Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Queue, Worker } from 'bullmq';
import videoConfig from '../../config/video.config';
import type { Video } from '../entities/video.entity';
import { VideoStorage } from '../storage/video-storage.service';
import { VideoErrorCode, VideoStatus } from '../video.constants';
import { VideosRepository } from '../videos.repository';
import { VideoProcessor } from './video-processor.service';

const QUEUE_NAME = 'video-processing';
const JOB_NAME = 'process-video';
const RECONCILE_INTERVAL_MS = 2000;
const BATCH_SIZE = 50;
interface VideoJob {
  videoId: string;
}

@Injectable()
export class VideoJobs implements OnModuleDestroy {
  private readonly logger = new Logger(VideoJobs.name);
  private queue?: Queue<VideoJob, void, typeof JOB_NAME>;
  private worker?: Worker<VideoJob, void, typeof JOB_NAME>;
  private timer?: NodeJS.Timeout;
  private activeTick?: Promise<void>;
  private stopping = false;
  private processingCursor?: string;
  private expiredCursor?: string;

  constructor(
    @Inject(videoConfig.KEY)
    private readonly config: ConfigType<typeof videoConfig>,
    private readonly videos: VideosRepository,
    private readonly storage: VideoStorage,
    private readonly processor: VideoProcessor,
  ) {}

  async start(): Promise<void> {
    const connection = {
      host: this.config.redisHost,
      port: this.config.redisPort,
    };
    const queue = new Queue<VideoJob, void, typeof JOB_NAME>(QUEUE_NAME, {
      connection: {
        ...connection,
        enableOfflineQueue: false,
        maxRetriesPerRequest: 1,
      },
    });
    this.queue = queue;
    queue.on('error', (error) => this.logger.error(error.message));
    await queue.waitUntilReady();

    this.worker = new Worker<VideoJob, void, typeof JOB_NAME>(
      QUEUE_NAME,
      (job) => this.processor.process(job.data.videoId),
      { connection, concurrency: 1 },
    );
    this.worker.on('error', (error) => this.logger.error(error.message));
    await this.worker.waitUntilReady();
    this.schedule(queue);
    this.logger.log(`Consuming ${QUEUE_NAME}`);
  }

  private schedule(queue: Queue<VideoJob, void, typeof JOB_NAME>): void {
    this.activeTick = this.reconcile(queue)
      .catch((error: unknown) => this.logFailure('Reconciliation', error))
      .finally(() => {
        if (!this.stopping) {
          this.timer = setTimeout(
            () => this.schedule(queue),
            RECONCILE_INTERVAL_MS,
          );
        }
      });
  }

  private async reconcile(
    queue: Queue<VideoJob, void, typeof JOB_NAME>,
  ): Promise<void> {
    const pending = await this.videos.findProcessingBatch(
      BATCH_SIZE,
      this.processingCursor,
    );
    this.processingCursor =
      pending.length === BATCH_SIZE ? pending.at(-1)?.id : undefined;
    for (const video of pending) {
      try {
        const job = await queue.getJob(video.id);
        if (!job) {
          await queue.add(
            JOB_NAME,
            { videoId: video.id },
            {
              jobId: video.id,
              attempts: 3,
              backoff: { type: 'exponential', delay: 1000 },
              removeOnComplete: true,
            },
          );
        } else if ((await job.getState()) === 'failed') {
          await this.videos.finishProcessing(video.id, {
            status: VideoStatus.Error,
            errorCode: VideoErrorCode.ProcessingFailed,
          });
          await job.remove();
        }
      } catch (error) {
        this.logFailure(`Job ${video.id}`, error);
      }
    }

    const expired = await this.videos.findExpiredBatch(
      BATCH_SIZE,
      this.expiredCursor,
    );
    this.expiredCursor =
      expired.length === BATCH_SIZE ? expired.at(-1)?.id : undefined;
    for (const video of expired) {
      try {
        await this.expireDraft(video);
      } catch (error) {
        this.logFailure(`Upload ${video.id}`, error);
      }
    }
  }

  private async expireDraft({
    id,
    channelId,
  }: Pick<Video, 'id' | 'channelId'>): Promise<void> {
    await this.videos.withUploadLock(id, channelId, async (video) => {
      if (
        video.status !== VideoStatus.Draft ||
        video.uploadExpiresAt.getTime() > Date.now()
      )
        return;
      if (
        await this.storage.hasOriginal(video.objectKey, Number(video.sizeBytes))
      ) {
        return { status: VideoStatus.Processing, uploadId: null };
      }
      if (video.uploadId)
        await this.storage.abort(video.objectKey, video.uploadId);
      return {
        status: VideoStatus.Error,
        errorCode: VideoErrorCode.UploadExpired,
        uploadId: null,
      };
    });
  }

  private logFailure(operation: string, error: unknown): void {
    this.logger.warn(
      `${operation}: ${error instanceof Error ? error.message : 'unknown error'}`,
    );
  }

  async onModuleDestroy(): Promise<void> {
    this.stopping = true;
    clearTimeout(this.timer);
    await this.activeTick;
    await this.worker?.close();
    await this.queue?.close();
  }
}
