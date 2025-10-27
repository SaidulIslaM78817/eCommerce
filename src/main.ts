import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe, ClassSerializerInterceptor, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  
  try {
    const app = await NestFactory.create(AppModule);
    const configService = app.get(ConfigService);
    const reflector = app.get(Reflector);
    
    // Global pipes
    app.useGlobalPipes(new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }));
    
    // Global interceptors
    app.useGlobalInterceptors(new ClassSerializerInterceptor(reflector));
    
    // Global filters
    app.useGlobalFilters(new AllExceptionsFilter());
    
    // CORS configuration
    app.enableCors({
      origin: ['http://localhost:3001', 'http://localhost:3000'],
      credentials: true,
    });
    
    // Global prefix
    app.setGlobalPrefix('api');
    
    const port = configService.get<number>('PORT') || 3000;
    await app.listen(port);
    
    logger.log(`🚀 Application is running on: http://localhost:${port}`);
    logger.log(`📝 Environment: ${configService.get<string>('NODE_ENV')}`);
    
  } catch (error) {
    logger.error('Failed to start application:', error);
    process.exit(1);
  }
}

bootstrap();