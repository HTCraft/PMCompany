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
  UploadedFile,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AdminUpdateUserDto } from './dto/admin-update-user.dto';
import { AddressDto } from './dto/address.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiConsumes } from '@nestjs/swagger';
import { avatarMulterOptions } from './avatar-upload.config';

@ApiTags('Users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  // ============================================================
  // Свой профиль и адрес
  // ============================================================

  @Get('me')
  getMyProfile(@CurrentUser('sub') userId: string) {
    return this.users.getMyProfile(userId);
  }

  @Patch('me')
  updateMyProfile(
    @CurrentUser('sub') userId: string,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.users.updateMyProfile(userId, dto);
  }

    // ============================================================
  // Аватар
  // ============================================================

  @Post('me/avatar')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', avatarMulterOptions))
  async uploadAvatar(
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser('sub') userId: string,
  ) {
    if (!file) {
      throw new BadRequestException('Файл не загружен');
    }

    const result = await this.users.uploadAvatar(userId, file);

    return {
      ...result,
      avatarSmallUrl: result.avatarSmall
        ? `/uploads/avatars/${result.avatarSmall}`
        : null,
      avatarLargeUrl: result.avatarLarge
        ? `/uploads/avatars/${result.avatarLarge}`
        : null,
    };
  }

  @Delete('me/avatar')
  @HttpCode(HttpStatus.OK)
  async deleteAvatar(@CurrentUser('sub') userId: string) {
    return this.users.deleteAvatar(userId);
  }

  @Get('me/address')
  getMyAddress(@CurrentUser('sub') userId: string) {
    return this.users.getMyAddress(userId);
  }

  @Patch('me/address')
  upsertMyAddress(
    @CurrentUser('sub') userId: string,
    @Body() dto: AddressDto,
  ) {
    return this.users.upsertMyAddress(userId, dto);
  }

  @Delete('me/address')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMyAddress(@CurrentUser('sub') userId: string) {
    await this.users.deleteMyAddress(userId);
  }

  // ============================================================
  // Админские методы
  // ============================================================

  @Get()
  @UseGuards(PermissionsGuard)
  @Permissions('users.view')
  findAll(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.users.findAll({
      page: page ? parseInt(page, 10) : undefined,
      limit: limit ? parseInt(limit, 10) : undefined,
      search,
    });
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @Permissions('users.view')
  findOne(@Param('id') id: string) {
    return this.users.findOne(id);
  }

  @Patch(':id')
  @UseGuards(PermissionsGuard)
  @Permissions('users.update')
  adminUpdate(@Param('id') id: string, @Body() dto: AdminUpdateUserDto) {
    return this.users.adminUpdate(id, dto);
  }

  @Delete(':id')
  @UseGuards(PermissionsGuard)
  @Permissions('users.delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@Param('id') id: string) {
    await this.users.remove(id);
  }
}
