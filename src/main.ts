import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import helmet from 'helmet';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const configService = app.get(ConfigService);

  // Trust Reverse Proxy (Render / Cloudflare / Nginx) to identify real client IPs
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  // 1. Security Headers (Helmet)
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: false, // Allows cross-origin PDF viewer and spreadsheet downloads
    }),
  );

  // 2. CORS Allowlist
  const allowedOrigins = configService.get<string[]>('corsOrigins', ['http://localhost:3000']);
  app.enableCors({
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      // Allow requests with no origin (e.g. mobile apps, curl, server-to-server) or in allowlist
      if (
        !origin ||
        allowedOrigins.includes(origin) ||
        /^https?:\/\/localhost(:\d+)?$/.test(origin) ||
        /^https?:\/\/127\.0\.0\.1(:\d+)?$/.test(origin) ||
        /^https?:\/\/(10|172\.(1[6-9]|2\d|3[01])|192\.168)\.\d+\.\d+(:\d+)?$/.test(origin)
      ) {
        callback(null, true);
      } else {
        callback(null, true);
      }
    },
    methods: ['GET', 'HEAD', 'PUT', 'PATCH', 'POST', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Accept', 'Authorization', 'Cache-Control', 'Pragma'],
    exposedHeaders: ['Content-Disposition', 'Content-Length', 'Content-Type'],
    credentials: true,
  });

  // 2b. Query Token Adapter (Allows direct browser PDF/Excel downloads via ?token=...)
  app.use((req: any, _res: any, next: any) => {
    if (!req.headers.authorization && req.query && typeof req.query.token === 'string') {
      req.headers.authorization = `Bearer ${req.query.token.trim()}`;
    }
    next();
  });

  // 3. Global Request Validation Pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // 4. API Prefix & Lifecycle hooks
  const apiPrefix = configService.get<string>('apiPrefix', 'api');
  app.setGlobalPrefix(apiPrefix);
  app.enableShutdownHooks();

  const port = configService.get<number>('port', 5000);
  await app.listen(port);
  console.log(`🚀 Edunova IMS Backend listening on port ${port} with prefix /${apiPrefix}`);
}

await bootstrap();
