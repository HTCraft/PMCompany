import {
  IsString,
  IsUUID,
  MinLength,
  MaxLength,
} from 'class-validator';

export class CreateTicketDto {
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  title: string;

  @IsString()
  @MinLength(10)
  @MaxLength(20000)
  description: string;

  @IsUUID()
  categoryId: string;

  @IsUUID()
  priorityId: string;
}