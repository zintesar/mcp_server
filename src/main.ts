import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { WinstonModule } from 'nest-winston';
import { AppModule } from './app.module';
import { ValidateInputPipe } from './middleware/validate';
import { winstonLogOptions, HttpPortLog } from './config/winstonLog';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: WinstonModule.createLogger(winstonLogOptions),
  });

  const allowedOrigins = (process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin not allowed by CORS'));
      }
    },
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Mcp-Session-Id',
      'MCP-Protocol-Version',
    ],
    credentials: false,
  });

  app.useGlobalPipes(new ValidateInputPipe());

  const port = Number(process.env.PORT) || 3000;
  // Step 2: bind to localhost only until Step 3 security is approved.
  const host = '127.0.0.1';

  await app.listen(port, host, () => HttpPortLog(port));
}

void bootstrap();
