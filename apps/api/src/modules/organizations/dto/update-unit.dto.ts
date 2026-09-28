import { PartialType, OmitType } from '@nestjs/swagger';
import { CreateUnitDto } from './create-unit.dto';

/**
 * При редактировании нельзя менять parentId — для этого отдельный эндпоинт move.
 * Также нельзя менять typeId (тип фиксируется при создании). Если нужно — админ
 * удалит и создаст заново.
 */
export class UpdateUnitDto extends PartialType(
  OmitType(CreateUnitDto, ['parentId', 'typeId'] as const),
) {}