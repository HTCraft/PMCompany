import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { PrismaModule } from './prisma/prisma.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { JwtAuthGuard } from './modules/auth/guards/jwt-auth.guard';
import configuration from './config/configuration';
import { PagesModule } from './modules/pages/pages.module';
import { ForumModule } from './modules/forum/forum.module';
import { ClassifiedsModule } from './modules/classifieds/classifieds.module';
import { ServeStaticModule } from '@nestjs/serve-static';
import { join } from 'path';
import { ChatModule } from './modules/chat/chat.module';
import { RedisModule } from './redis/redis.module';
import { MailModule } from './mail/mail.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrganizationsModule } from './modules/organizations/organizations.module';
import { TicketsModule } from './modules/tickets/tickets.module';
import { ScheduleModule } from '@nestjs/schedule';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HealthModule } from './modules/health/health.module';
import { VideoModule } from './modules/video/video.module';
import { TasksModule } from './modules/tasks/tasks.module';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    ThrottlerModule.forRoot({
      throttlers: [
        { name: 'short', ttl: 1000, limit: 10 },
        { name: 'medium', ttl: 60000, limit: 100 },
        { name: 'long', ttl: 3600000, limit: 1000 },
      ],
    }),
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
      load: [configuration],
    }),
    ServeStaticModule.forRoot({
      rootPath: join(process.cwd(), 'uploads'),
      serveRoot: '/uploads',           // URL-префикс
      serveStaticOptions: {
        index: false,                   // не отдавать index.html
        fallthrough: true,              // пропускать несуществующие файлы дальше
      },
    }),
    PrismaModule,
    RedisModule,
    MailModule,
    RbacModule,
    AuthModule,
    UsersModule,
    PagesModule,
    ForumModule,
    ClassifiedsModule,
    ChatModule,
    NotificationsModule,
    OrganizationsModule,
    TicketsModule,
    DashboardModule,
    HealthModule,
    VideoModule,
    TasksModule,
  ],
  providers: [
    // {
    //   provide: APP_GUARD,
    //   useClass: ThrottlerGuard,
    // },
    {
      provide: APP_GUARD,
      useClass: JwtAuthGuard,
    },
  ],
})
export class AppModule {}
