import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

const bootstrapLogger = new Logger('Bootstrap');

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);

  // Helmet — защитные HTTP-заголовки
  app.use(
    helmet({
      // CSP отключаем — иначе будут проблемы с AdminLTE, Bootstrap Icons, inline-скриптами
      contentSecurityPolicy: false,
      // Cross-Origin-Resource-Policy: разрешаем отдавать статику (uploads) на наш фронтенд
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(cookieParser());

  // CORS для production
  const corsOrigin = config.get<string>('corsOrigin') ?? 'http://localhost:5173';
  app.enableCors({
    origin: corsOrigin.split(',').map((s) => s.trim()),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.useGlobalFilters(new PrismaExceptionFilter());

  app.setGlobalPrefix('api');

  // Swagger
  const swaggerConfig = new DocumentBuilder()
    .setTitle('PMCompany API')
    .setDescription('API информационного портала PMCompany')
    .setVersion('1.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        name: 'Authorization',
        description: 'Введите access-токен',
        in: 'header',
      },
      'access-token',
    )
    .addCookieAuth('pmc_refresh', {
      type: 'apiKey',
      in: 'cookie',
      name: 'pmc_refresh',
      description: 'Refresh-токен (HttpOnly cookie)',
    })
    .addTag('Auth', 'Аутентификация и сессии')
    .addTag('Users', 'Пользователи и профили')
    .addTag('RBAC', 'Роли, права, группы')
    .addTag('Pages', 'Информационные страницы (CMS)')
    .addTag('Forum', 'Форум')
    .addTag('Classifieds', 'Доска объявлений')
    .addTag('Chat', 'Чат')
    .addTag('Notifications', 'Уведомления')
    .addTag('Organizations', 'Оргструктура')
    .addTag('Tickets', 'Система заявок')
    .addTag('Dashboard', 'Дашборд')
    .build();

    const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, swaggerDocument, {
      useGlobalPrefix: true,
      swaggerOptions: {
        persistAuthorization: true,   // токен сохраняется между перезагрузками страницы
        tagsSorter: 'alpha',          // сортировка тегов по алфавиту
        operationsSorter: 'alpha',    // сортировка эндпоинтов по алфавиту
      },
      customSiteTitle: 'PMCompany API Docs',
    });

  bootstrapLogger.log('Swagger initialized');

  const port = config.get<number>('port', 3500);
  await app.listen(port);

  bootstrapLogger.log(`API запущен на http://localhost:${port}/api`);
  bootstrapLogger.log(`Swagger: http://localhost:${port}/api/docs`);
}

bootstrap();
