import type { INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import type { Request, Response } from 'express';
import helmet from 'helmet';
import { getEnv } from './config/env';

function isAllowedOrigin(origin: string, allowedOrigins: string[]): boolean {
  if (allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
    return true;
  }
  // Allow Vercel deployment preview URLs matching an allowed *.vercel.app project slug
  for (const allowed of allowedOrigins) {
    const match = /^https:\/\/([a-z0-9-]+)\.vercel\.app$/i.exec(allowed);
    if (match) {
      const slug = match[1];
      const previewRegex = new RegExp(`^https://${slug}-[a-z0-9-]+\\.vercel\\.app$`, 'i');
      if (previewRegex.test(origin)) {
        return true;
      }
    }
  }
  return false;
}

export function configureApp(app: INestApplication): void {
  const env = getEnv();

  const expressApp = app as NestExpressApplication;
  if (typeof expressApp.useBodyParser === 'function') {
    expressApp.useBodyParser('json', { limit: '10mb' });
    expressApp.useBodyParser('urlencoded', { extended: true, limit: '10mb' });
  }

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );
  app.setGlobalPrefix(env.API_PREFIX);

  const allowedOrigins = env.CORS_ORIGINS.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || isAllowedOrigin(origin, allowedOrigins)) {
        callback(null, true);
      } else {
        callback(null, false);
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle('FinTrack Assistant API')
    .setDescription('REST API Personal Finance Tracker & AI Assistant (/api/v1)')
    .setVersion('1.0.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const httpAdapter = app.getHttpAdapter();
  httpAdapter.get('/', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      service: 'fintrack-api',
      health: `/${env.API_PREFIX}/health`,
      docs: '/api/docs',
    });
  });
}
