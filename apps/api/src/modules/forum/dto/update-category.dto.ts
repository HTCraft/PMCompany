import { PartialType } from '@nestjs/swagger';
import { CreateForumCategoryDto } from './create-category.dto';

export class UpdateForumCategoryDto extends PartialType(CreateForumCategoryDto) {}
