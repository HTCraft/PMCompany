import { IsString, IsOptional, IsBoolean, MinLength, MaxLength } from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(20000)
  content: string;

  /**
   * Внутренний комментарий — виден только SUPPORT и админам.
   * Только они могут создавать внутренние комментарии.
   */
  @IsOptional()
  @IsBoolean()
  isInternal?: boolean;
}