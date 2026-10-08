import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';

export class UpdateTopicDto {
  @ApiPropertyOptional()
  @IsString()
  @Length(3, 200)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional({ description: 'Только для модераторов' })
  @IsBoolean()
  @IsOptional()
  isPinned?: boolean;

  @ApiPropertyOptional({ description: 'Только для модераторов' })
  @IsBoolean()
  @IsOptional()
  isLocked?: boolean;
}
