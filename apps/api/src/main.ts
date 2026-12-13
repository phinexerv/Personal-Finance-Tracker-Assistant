import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { getEnv } from './config/env';

async function bootstrap() {
  const env = getEnv();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  configureApp(app);

  await app.listen(env.API_PORT);
  Logger.log(
    `FinTrack API berjalan di http://localhost:${env.API_PORT}/${env.API_PREFIX} (Swagger: /api/docs)`,
    'Bootstrap',
  );
}

bootstrap();
