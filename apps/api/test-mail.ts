import 'dotenv/config';   // ← первой строкой, ДО всех остальных импортов

import { NestFactory } from '@nestjs/core';
import { AppModule } from './src/app.module';
import { MailService } from './src/mail/mail.service';

(async () => {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['log', 'warn', 'error'],
  });

  const mail = app.get(MailService);
  await mail.sendNotificationEmail('test@example.com', {
    title: 'Проверка ' + new Date().toISOString(),
    body: 'Если вы видите это письмо — SMTP работает.',
    link: '/notifications.html',
  });

  console.log('Скрипт завершён');
  await new Promise((r) => setTimeout(r, 3000));
  await app.close();
})();
