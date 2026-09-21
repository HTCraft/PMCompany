import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { PagesService } from './pages.service';
import { CreatePageDto } from './dto/create-page.dto';
import { UpdatePageDto } from './dto/update-page.dto';
import { QueryPagesDto } from './dto/query-pages.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Pages')
@Controller('pages')
export class PagesController {
  constructor(private readonly pages: PagesService) {}

  // ============================================================
  // Публичные эндпоинты
  // ============================================================

  @Public()
  @Get('public/:slug')
  findPublished(@Param('slug') slug: string) {
    return this.pages.findPublishedBySlug(slug);
  }

  @Public()
  @Get('public')
  findAllPublished() {
    return this.pages.findAllPublished();
  }

  // ============================================================
  // Админские эндпоинты
  // ============================================================

  @ApiBearerAuth()
  @Get()
  @UseGuards(PermissionsGuard)
  @Permissions('pages.view')
  findAll(@Query() query: QueryPagesDto) {
    return this.pages.findAll(query);
  }

  @ApiBearerAuth()
  @Get(':id')
  @UseGuards(PermissionsGuard)
  @Permissions('pages.view')
  findOne(@Param('id') id: string) {
    return this.pages.findById(id);
  }

  @ApiBearerAuth()
  @Post()
  @UseGuards(PermissionsGuard)
  @Permissions('pages.create')
  create(
    @Body() dto: CreatePageDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.pages.create(dto, userId);
  }

  @ApiBearerAuth()
  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @Permissions('pages.update')
  update(@Param('id') id: string, @Body() dto: UpdatePageDto) {
    return this.pages.update(id, dto);
  }

  @ApiBearerAuth()
  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @Permissions('pages.delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.pages.remove(id);
  }
}
