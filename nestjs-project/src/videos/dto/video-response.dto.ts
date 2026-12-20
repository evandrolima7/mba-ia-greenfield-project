import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Video } from '../entities/video.entity';
import {
  partCount,
  VIDEO_CONTENT_TYPES,
  VIDEO_PART_SIZE,
  VideoErrorCode,
  VideoStatus,
} from '../video.constants';
import type { VideoContentType, VideoMetadata } from '../video.constants';

class VideoUploadDto {
  @ApiProperty()
  partSize: number;

  @ApiProperty()
  partCount: number;

  @ApiProperty()
  expiresAt: Date;
}

class VideoMetadataDto implements VideoMetadata {
  @ApiProperty()
  format: string;

  @ApiProperty()
  width: number;

  @ApiProperty()
  height: number;

  @ApiProperty()
  videoCodec: string;

  @ApiProperty({ type: [String] })
  audioCodecs: string[];
}

export class VideoResponseDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty()
  title: string;

  @ApiProperty({ enum: VideoStatus })
  status: VideoStatus;

  @ApiProperty({ enum: [...VIDEO_CONTENT_TYPES] })
  contentType: VideoContentType;

  @ApiProperty()
  sizeBytes: number;

  @ApiProperty({ type: Number, nullable: true })
  durationMs: number | null;

  @ApiProperty({ type: VideoMetadataDto, nullable: true })
  metadata: VideoMetadataDto | null;

  @ApiProperty({ enum: VideoErrorCode, nullable: true })
  errorCode: VideoErrorCode | null;

  @ApiProperty()
  createdAt: Date;

  @ApiPropertyOptional({ type: VideoUploadDto })
  upload?: VideoUploadDto;
}

export function toVideoResponse(video: Video): VideoResponseDto {
  const sizeBytes = Number(video.sizeBytes);
  return {
    id: video.id,
    title: video.title,
    status: video.status,
    contentType: video.contentType,
    sizeBytes,
    durationMs: video.durationMs === null ? null : Number(video.durationMs),
    metadata: video.metadata,
    errorCode: video.errorCode,
    createdAt: video.createdAt,
    ...(video.status === VideoStatus.Draft && {
      upload: {
        partSize: VIDEO_PART_SIZE,
        partCount: partCount(sizeBytes),
        expiresAt: video.uploadExpiresAt,
      },
    }),
  };
}
