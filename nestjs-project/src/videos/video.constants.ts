export const MAX_VIDEO_SIZE = 10 * 1024 ** 3;
export const VIDEO_PART_SIZE = 64 * 1024 ** 2;
export const MAX_VIDEO_PARTS = MAX_VIDEO_SIZE / VIDEO_PART_SIZE;
export const UPLOAD_SESSION_MS = 24 * 60 * 60 * 1000;
export const PRESIGNED_URL_SECONDS = 15 * 60;
export const VIDEO_CONTENT_TYPES = ['video/mp4', 'video/webm'] as const;

export type VideoContentType = (typeof VIDEO_CONTENT_TYPES)[number];

export enum VideoStatus {
  Draft = 'draft',
  Processing = 'processing',
  Ready = 'ready',
  Error = 'error',
}

export enum VideoErrorCode {
  Invalid = 'INVALID_VIDEO',
  ProcessingFailed = 'PROCESSING_FAILED',
  UploadExpired = 'UPLOAD_EXPIRED',
}

export interface VideoMetadata {
  format: string;
  width: number;
  height: number;
  videoCodec: string;
  audioCodecs: string[];
}

export function partCount(sizeBytes: number): number {
  return Math.ceil(sizeBytes / VIDEO_PART_SIZE);
}

export function partSize(sizeBytes: number, partNumber: number): number {
  return Math.min(
    VIDEO_PART_SIZE,
    sizeBytes - (partNumber - 1) * VIDEO_PART_SIZE,
  );
}
