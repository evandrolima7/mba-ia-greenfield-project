import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
  UpdateDateColumn,
} from 'typeorm';
import { Channel } from '../../channels/entities/channel.entity';
import { VideoStatus } from '../video.constants';
import type {
  VideoContentType,
  VideoErrorCode,
  VideoMetadata,
} from '../video.constants';

@Entity('videos')
@Check('CK_videos_size_bytes', 'size_bytes BETWEEN 1 AND 10737418240')
@Unique('UQ_videos_object_key', ['objectKey'])
@Index('IDX_videos_channel', ['channelId'])
@Index('IDX_videos_status_id', ['status', 'id'])
@Index('IDX_videos_draft_expiry', ['uploadExpiresAt'], {
  where: "status = 'draft'",
})
export class Video {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'channel_id', type: 'uuid' })
  channelId: string;

  @ManyToOne(() => Channel, { nullable: false })
  @JoinColumn({
    name: 'channel_id',
    foreignKeyConstraintName: 'FK_videos_channel',
  })
  channel: Channel;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ name: 'content_type', type: 'varchar', length: 32 })
  contentType: VideoContentType;

  @Column({ name: 'size_bytes', type: 'bigint' })
  sizeBytes: string;

  @Column({
    type: 'enum',
    enum: VideoStatus,
    enumName: 'videos_status_enum',
    default: VideoStatus.Draft,
  })
  status: VideoStatus;

  @Column({ name: 'object_key', type: 'varchar', length: 128 })
  objectKey: string;

  @Column({
    name: 'thumbnail_key',
    type: 'varchar',
    length: 128,
    nullable: true,
  })
  thumbnailKey: string | null;

  @Column({ name: 'upload_id', type: 'text', nullable: true })
  uploadId: string | null;

  @Column({ name: 'upload_expires_at', type: 'timestamptz' })
  uploadExpiresAt: Date;

  @Column({ name: 'duration_ms', type: 'bigint', nullable: true })
  durationMs: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: VideoMetadata | null;

  @Column({ name: 'error_code', type: 'varchar', length: 32, nullable: true })
  errorCode: VideoErrorCode | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
