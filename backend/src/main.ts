import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  // 3001 keeps port 3000 free for the Next.js frontend.
  await app.listen(process.env.PORT ?? 3001);
}
bootstrap();
