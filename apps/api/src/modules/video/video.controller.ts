import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { RbacService } from '../rbac/rbac.service';
import { VideoService } from './video.service';
import { CreateVideoRoomDto } from './dto/create-video-room.dto';
import { UpdateVideoRoomDto } from './dto/update-video-room.dto';

interface AuthRequest extends Request {
  user: JwtPayload;
}

@ApiTags('Video')
@ApiBearerAuth('bearer')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('video/rooms')
export class VideoController {
  constructor(
    private readonly video: VideoService,
    private readonly rbac: RbacService,
  ) {}

  private async canManageAll(userId: string): Promise<boolean> {
    return this.rbac.hasAnyPermission(userId, ['video.room.manage']);
  }

  @Get()
  @Permissions('video.view')
  async list(@Req() req: AuthRequest) {
    const canManageAll = await this.canManageAll(req.user.sub);
    return this.video.listRooms(req.user.sub, canManageAll);
  }

  @Get(':id')
  @Permissions('video.view')
  async get(@Param('id') id: string) {
    return this.video.getRoomById(id);
  }

  @Post()
  @Permissions('video.view')
  async create(@Req() req: AuthRequest, @Body() dto: CreateVideoRoomDto) {
    return this.video.createRoom(req.user.sub, dto);
  }

  @Patch(':id')
  @Permissions('video.view')
  async update(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: UpdateVideoRoomDto,
  ) {
    const canManageAll = await this.canManageAll(req.user.sub);
    return this.video.updateRoom(id, req.user.sub, canManageAll, dto);
  }

  @Delete(':id')
  @Permissions('video.view')
  async remove(@Req() req: AuthRequest, @Param('id') id: string) {
    const canManageAll = await this.canManageAll(req.user.sub);
    return this.video.deleteRoom(id, req.user.sub, canManageAll);
  }

  @Post(':id/join')
  @Permissions('video.view')
  async join(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.video.joinRoom(
      id,
      req.user.sub,
      req.headers['user-agent'] as string | undefined,
      req.ip,
    );
  }

  @Post(':id/leave')
  @Permissions('video.view')
  async leave(@Req() req: AuthRequest, @Param('id') id: string) {
    return this.video.leaveRoom(id, req.user.sub);
  }
}
