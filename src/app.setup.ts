import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';

/** Settings shared by `main.ts` and the end-to-end tests, so both run the same app. */
export function configureApp<T extends INestApplication>(app: T): T {
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  app.enableShutdownHooks();
  return app;
}
