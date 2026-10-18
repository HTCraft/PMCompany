import { PartialType } from '@nestjs/swagger';
import { CreateVideoRoomDto } from './create-video-room.dto';

export class UpdateVideoRoomDto extends PartialType(CreateVideoRoomDto) {}