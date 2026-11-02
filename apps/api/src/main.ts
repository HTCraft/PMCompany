import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger, INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { IoAdapter } from '@nestjs/platform-socket.io';
import type { ServerOptions } from 'socket.io';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

const bootstrapLogger = new Logger('Bootstrap');

/**
 * IoAdapter с CORS из ConfigService.
 * Нужен, чтобы origin для WebSocket брался из того же источника,
 * что и HTTP-CORS, а не из process.env в момент загрузки модуля.
 */
class ConfiguredIoAdapter extends IoAdapter {
  constructor(
    app: INestApplication,
    private readonly origins: string[],
  ) {
    super(app);
  }

  createIOServer(port: number, options?: ServerOptions) {
    return super.createIOServer(port, {
      ...options,
      cors: {
        origin: this.origins,
        credentials: true,
      },
    });
  }
}

async function bootstrap() {
  // Явно указываем Express-адаптер, чтобы был доступен app.set(...)
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const config = app.get(ConfigService);

  const isProd = config.get<boolean>('isProd') === true;

  // trust proxy нужен только за прокси (Render).
  if (isProd) {
    app.set('trust proxy', 1);
  }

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

  // CORS — список origin через запятую из конфига
  const corsOrigin =
    config.get<string>('corsOrigin') ?? 'http://localhost:5173';
  const corsOrigins = corsOrigin.split(',').map((s) => s.trim());

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
  });

  // WebSocket-CORS — тот же список origin (единый источник правды)
  app.useWebSocketAdapter(new ConfiguredIoAdapter(app, corsOrigins));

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
      'bearer',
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
    .addTag('Video', 'Видеоконференции')
    .addTag('Tasks', 'Трекер задач (Kanban/Gantt)')
    .build();

  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, swaggerDocument, {
    useGlobalPrefix: true,
    swaggerOptions: {
      persistAuthorization: true,
      tagsSorter: 'alpha',
      operationsSorter: 'alpha',
    },
    customSiteTitle: 'PMCompany API Docs',
  });

  bootstrapLogger.log('Swagger initialized');

  const port = config.get<number>('port', 3500);
  await app.listen(port);

  bootstrapLogger.log(
    `API запущен (${config.get<string>('nodeEnv')}) на порту ${port}`,
  );
  bootstrapLogger.log(`Swagger: /api/docs`);
  bootstrapLogger.log(`APP_URL: ${config.get<string>('appUrl')}`);
}

bootstrap();
