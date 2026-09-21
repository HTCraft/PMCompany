import { Module } from '@nestjs/common';
import { ClassifiedsService } from './classifieds.service';
import { ClassifiedsController } from './classifieds.controller';

@Module({
  controllers: [ClassifiedsController],
  providers: [ClassifiedsService],
  exports: [ClassifiedsService],
})
export class ClassifiedsModule {}