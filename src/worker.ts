import { NestFactory } from "@nestjs/core";

import { WorkerAppModule } from "./worker-app.module.js";

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(WorkerAppModule);

  app.enableShutdownHooks();
}

void bootstrap();
