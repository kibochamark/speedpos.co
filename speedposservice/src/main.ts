import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';

async function bootstrap() {
  // Plain Nest bootstrap now - this service no longer mounts a Better Auth
  // instance (that moved to customerfacing), so there's no longer a need to
  // disable Nest's own body parser or hand-mount an Express handler.
  // bufferLogs holds everything Nest logs during startup until the Pino
  // logger below is actually wired in, so nothing from bootstrap is lost or
  // printed through the (now unused) default Nest logger instead.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));

  // The browser calls /v1/* cross-origin from customerfacing. Auth itself
  // (sign-in, token mint) happens same-origin on customerfacing's side and
  // never reaches this service - this CORS config is purely for the
  // business API.
  app.enableCors({
    origin: [process.env.FRONTEND_URL!],
    credentials: true,
  });

  // whitelist strips unknown fields, transform coerces payloads to their
  // DTO types (e.g. InternalClaimsController's ResolveClaimsDto).
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));

  // URI versioning: every business route is /v{n}/..., e.g. GET /v1/auth/me.
  // Routes get v1 automatically unless they declare @Version('2') or
  // VERSION_NEUTRAL (see InternalClaimsController) - PermissionsGuard
  // (registered as APP_GUARD) runs identically regardless of which version
  // matched; versioning only affects routing, not auth.
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: '1',
  });

  await app.listen(process.env.PORT ?? 3000);
}
bootstrap();
