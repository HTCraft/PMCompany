import { Module } from '@nestjs/common';
import { ClassifiedsService } from './classifieds.service';
import { ClassifiedsController } from './classifieds.controller';
import { NotificationsModule } from '../notifications/notifications.module';

@Module({
  imports: [NotificationsModule],
  controllers: [ClassifiedsController],
  providers: [ClassifiedsService],
  exports: [ClassifiedsService],
})
export class ClassifiedsModule {}
