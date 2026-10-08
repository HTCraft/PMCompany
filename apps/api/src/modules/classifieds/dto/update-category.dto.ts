import { PartialType } from '@nestjs/swagger';
import { CreateListingCategoryDto  } from './create-category.dto';

export class UpdateListingCategoryDto extends PartialType(CreateListingCategoryDto ) {}
