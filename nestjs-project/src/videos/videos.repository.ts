import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, LessThanOrEqual, MoreThan, Repository } from 'typeorm';
import type { DeepPartial } from 'typeorm';
import { Channel } from '../channels/entities/channel.entity';
import { Video } from './entities/video.entity';
import { VideoStatus } from './video.constants';
import { VideoException } from './video.exception';

@Injectable()
export class VideosRepository {
  constructor(
    private readonly dataSource: DataSource,
    @InjectRepository(Video) private readonly videos: Repository<Video>,
    @InjectRepository(Channel) private readonly channels: Repository<Channel>,
  ) {}

  async channelId(userId: string, creating = false): Promise<string> {
    const channel = await this.channels.findOne({
      where: { user_id: userId },
      select: { id: true },
    });
    if (!channel) {
      throw new VideoException(
        creating ? 'VIDEO_CHANNEL_NOT_FOUND' : 'VIDEO_NOT_FOUND',
      );
    }
    return channel.id;
  }

  create(fields: DeepPartial<Video>): Promise<Video> {
    return this.videos.save(this.videos.create(fields));
  }

  async findOwned(id: string, channelId: string): Promise<Video> {
    const video = await this.videos.findOneBy({ id, channelId });
    if (!video) throw new VideoException('VIDEO_NOT_FOUND');
    return video;
  }

  findProcessing(id: string): Promise<Video | null> {
    return this.videos.findOneBy({ id, status: VideoStatus.Processing });
  }

  findProcessingBatch(
    take: number,
    cursor?: string,
  ): Promise<Pick<Video, 'id'>[]> {
    return this.videos.find({
      select: { id: true },
      where: {
        status: VideoStatus.Processing,
        ...(cursor && { id: MoreThan(cursor) }),
      },
      order: { id: 'ASC' },
      take,
    });
  }

  findExpiredBatch(
    take: number,
    cursor?: string,
  ): Promise<Pick<Video, 'id' | 'channelId'>[]> {
    return this.videos.find({
      select: { id: true, channelId: true },
      where: {
        status: VideoStatus.Draft,
        uploadExpiresAt: LessThanOrEqual(new Date()),
        ...(cursor && { id: MoreThan(cursor) }),
      },
      order: { id: 'ASC' },
      take,
    });
  }

  async finishProcessing(
    id: string,
    result: Pick<Video, 'status'> &
      Partial<
        Pick<Video, 'metadata' | 'durationMs' | 'thumbnailKey' | 'errorCode'>
      >,
  ): Promise<void> {
    await this.videos.update({ id, status: VideoStatus.Processing }, result);
  }

  async withUploadLock(
    id: string,
    channelId: string,
    transition: (video: Video) => Promise<Partial<Video> | undefined>,
  ): Promise<Video> {
    return this.dataSource.transaction(async (manager) => {
      const video = await manager.findOne(Video, {
        where: { id, channelId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!video) throw new VideoException('VIDEO_NOT_FOUND');
      const change = await transition(video);
      return change ? manager.save(Video, Object.assign(video, change)) : video;
    });
  }
}
