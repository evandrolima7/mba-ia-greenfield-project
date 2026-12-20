import { Inject, Injectable, OnApplicationShutdown } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Readable } from 'node:stream';
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListPartsCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
  UploadPartCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import videoConfig from '../../config/video.config';
import { createS3Client } from './s3-client';
import type { VideoContentType } from '../video.constants';
import { partCount, partSize, PRESIGNED_URL_SECONDS } from '../video.constants';
import { VideoException } from '../video.exception';

@Injectable()
export class VideoStorage implements OnApplicationShutdown {
  private readonly internal: S3Client;
  private readonly external: S3Client;

  constructor(
    @Inject(videoConfig.KEY)
    private readonly config: ConfigType<typeof videoConfig>,
  ) {
    this.internal = createS3Client(config);
    this.external = createS3Client(config, config.publicEndpoint);
  }

  async initiate(key: string, contentType: VideoContentType): Promise<string> {
    const result = await this.internal.send(
      new CreateMultipartUploadCommand({
        ...this.object(key),
        ContentType: contentType,
      }),
    );
    if (!result.UploadId)
      throw new Error('Storage did not return an upload ID');
    return result.UploadId;
  }

  signPart(
    key: string,
    uploadId: string,
    partNumber: number,
    sizeBytes: number,
    expiresIn: number,
  ): Promise<string> {
    return getSignedUrl(
      this.external,
      new UploadPartCommand({
        ...this.object(key),
        UploadId: uploadId,
        PartNumber: partNumber,
        ContentLength: sizeBytes,
      }),
      { expiresIn, signableHeaders: new Set(['content-length']) },
    );
  }

  async complete(
    key: string,
    uploadId: string,
    sizeBytes: number,
  ): Promise<void> {
    const upload = { ...this.object(key), UploadId: uploadId };
    try {
      const listed = await this.internal.send(new ListPartsCommand(upload));
      const parts = listed.Parts ?? [];
      if (
        listed.IsTruncated ||
        parts.length !== partCount(sizeBytes) ||
        !parts.every(
          (part, index) =>
            part.PartNumber === index + 1 &&
            part.Size === partSize(sizeBytes, index + 1) &&
            part.ETag,
        )
      ) {
        throw new VideoException('VIDEO_UPLOAD_INCOMPLETE');
      }

      await this.internal.send(
        new CompleteMultipartUploadCommand({
          ...upload,
          MultipartUpload: {
            Parts: parts.map(({ PartNumber, ETag }) => ({ PartNumber, ETag })),
          },
        }),
        { abortSignal: AbortSignal.timeout(120_000) },
      );
    } catch (error) {
      if (error instanceof S3ServiceException) {
        if (error.name === 'NoSuchUpload') {
          throw new VideoException('VIDEO_UPLOAD_EXPIRED');
        }
        if (
          ['InvalidPart', 'InvalidPartOrder', 'EntityTooSmall'].includes(
            error.name,
          )
        ) {
          throw new VideoException('VIDEO_UPLOAD_INCOMPLETE');
        }
      }
      throw error;
    }
  }

  async abort(key: string, uploadId: string): Promise<void> {
    try {
      await this.internal.send(
        new AbortMultipartUploadCommand({
          ...this.object(key),
          UploadId: uploadId,
        }),
      );
    } catch (error) {
      if (
        !(error instanceof S3ServiceException) ||
        error.name !== 'NoSuchUpload'
      ) {
        throw error;
      }
    }
  }

  async hasOriginal(key: string, sizeBytes: number): Promise<boolean> {
    try {
      const response = await this.internal.send(
        new HeadObjectCommand(this.object(key)),
      );
      return response.ContentLength === sizeBytes;
    } catch (error) {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      ) {
        return false;
      }
      throw error;
    }
  }

  async readOriginal(key: string, abortSignal: AbortSignal): Promise<Readable> {
    const { Body } = await this.internal.send(
      new GetObjectCommand(this.object(key)),
      { abortSignal },
    );
    if (!(Body instanceof Readable))
      throw new Error('Object has no readable body');
    return Body;
  }

  async writeThumbnail(key: string, body: Buffer): Promise<void> {
    await this.internal.send(
      new PutObjectCommand({
        ...this.object(key),
        ContentType: 'image/jpeg',
        Body: body,
      }),
      { abortSignal: AbortSignal.timeout(30_000) },
    );
  }

  signRead(key: string, attachmentName?: string): Promise<string> {
    return getSignedUrl(
      this.external,
      new GetObjectCommand({
        ...this.object(key),
        ResponseCacheControl: 'private, no-store',
        ...(attachmentName && {
          ResponseContentDisposition: `attachment; filename="${attachmentName}"`,
        }),
      }),
      { expiresIn: PRESIGNED_URL_SECONDS },
    );
  }

  onApplicationShutdown(): void {
    this.internal.destroy();
    this.external.destroy();
  }

  private object(key: string) {
    return { Bucket: this.config.bucket, Key: key };
  }
}
