import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Channel } from '../channels/entities/channel.entity';
import { Video } from './entities/video.entity';
import { VideoStorage } from './storage/video-storage.service';
import { VideosController } from './videos.controller';
import { VideosRepository } from './videos.repository';
import { VideosService } from './videos.service';
import { VideoJobs } from './worker/video-jobs.service';
import { VideoProcessor } from './worker/video-processor.service';

@Module({
  imports: [TypeOrmModule.forFeature([Video, Channel])],
  controllers: [VideosController],
  providers: [
    VideosRepository,
    VideosService,
    VideoStorage,
    VideoJobs,
    VideoProcessor,
  ],
})
export class VideosModule {}
