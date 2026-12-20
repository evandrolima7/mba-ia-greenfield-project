import { registerAs } from '@nestjs/config';

export default registerAs('video', () => ({
  endpoint: process.env.VIDEO_STORAGE_ENDPOINT ?? 'http://storage:9000',
  publicEndpoint:
    process.env.VIDEO_STORAGE_PUBLIC_ENDPOINT ?? 'http://localhost:9000',
  region: process.env.VIDEO_STORAGE_REGION ?? 'us-east-1',
  bucket: process.env.VIDEO_STORAGE_BUCKET ?? 'streamtube-videos',
  accessKeyId: process.env.VIDEO_STORAGE_ACCESS_KEY ?? 'streamtube-local',
  secretAccessKey:
    process.env.VIDEO_STORAGE_SECRET_KEY ?? 'streamtube-local-storage',
  redisHost: process.env.VIDEO_REDIS_HOST ?? 'redis',
  redisPort: Number(process.env.VIDEO_REDIS_PORT ?? 6379),
}));
