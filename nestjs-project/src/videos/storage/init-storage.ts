import {
  CreateBucketCommand,
  HeadBucketCommand,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import type { BucketLocationConstraint } from '@aws-sdk/client-s3';
import { setTimeout } from 'node:timers/promises';
import videoConfig from '../../config/video.config';
import { createS3Client } from './s3-client';

async function initializeStorage(): Promise<void> {
  const config = videoConfig();
  const s3 = createS3Client(config);
  try {
    for (let attempt = 1; ; attempt++) {
      try {
        const bucket = { Bucket: config.bucket };
        try {
          await s3.send(new HeadBucketCommand(bucket));
        } catch (error) {
          if (
            !(error instanceof S3ServiceException) ||
            error.$metadata.httpStatusCode !== 404
          ) {
            throw error;
          }
          await s3.send(
            new CreateBucketCommand({
              ...bucket,
              ...(config.region !== 'us-east-1' && {
                CreateBucketConfiguration: {
                  LocationConstraint: config.region as BucketLocationConstraint,
                },
              }),
            }),
          );
        }
        await s3.send(new HeadBucketCommand(bucket));
        return;
      } catch (error) {
        if (attempt >= 20) throw error;
        await setTimeout(1500);
      }
    }
  } finally {
    s3.destroy();
  }
}

void initializeStorage().catch((error: unknown) => {
  console.error('Could not initialize object storage', error);
  process.exitCode = 1;
});
