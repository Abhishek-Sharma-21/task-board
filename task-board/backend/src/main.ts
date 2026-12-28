import { Logger, ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import compression from "compression";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { appConfig } from './config/app.config.js';
import { getAllowedOrigins } from './config/origin-policy.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const requestLogger = new Logger('HTTP');
  const expressApp = app.getHttpAdapter().getInstance();
  expressApp.disable('x-powered-by');
  app.use((request: Request, response: Response, next: NextFunction) => {
    const startedAt = process.hrtime.bigint();
    response.on('finish', () => {
      const durationMs =
        Number(process.hrtime.bigint() - startedAt) / 1_000_000;
      const route = request.route?.path
        ? `${request.baseUrl}${request.route.path}`
        : request.path;
      const message = `${request.method} ${route} ${response.statusCode} ${durationMs.toFixed(1)}ms`;

      if (durationMs >= 1_000) {
        requestLogger.warn(message);
      } else {
        requestLogger.log(message);
      }
    });
    next();
  });
  app.use((_request: unknown, response: { setHeader: (name: string, value: string) => void }, next: () => void) => {
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('X-Frame-Options', 'DENY');
    response.setHeader('Referrer-Policy', 'no-referrer');
    response.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });
  app.setGlobalPrefix('api');
  app.enableCors({ origin: getAllowedOrigins(), credentials: true });
  app.use(cookieParser());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.use(compression());
 await app.listen(appConfig.port);
}
await bootstrap();
