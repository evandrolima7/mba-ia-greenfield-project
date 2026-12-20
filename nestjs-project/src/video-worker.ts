import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { VideoJobs } from './videos/worker/video-jobs.service';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(AppModule);
  app.enableShutdownHooks();
  try {
    await app.get(VideoJobs).start();
  } catch (error) {
    await app.close();
    throw error;
  }
}

void bootstrap().catch((error: unknown) => {
  console.error('Could not start the video worker', error);
  process.exitCode = 1;
});
