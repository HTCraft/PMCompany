import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateVideoRoomDto } from './dto/create-video-room.dto';
import { UpdateVideoRoomDto } from './dto/update-video-room.dto';
import { randomBytes } from 'crypto';

@Injectable()
export class VideoService {
  constructor(private readonly prisma: PrismaService) {}

  private generateSlug(): string {
    return `room-${randomBytes(4).toString('hex')}`;
  }

  async listRooms(userId: string, canManageAll: boolean) {
    const where = canManageAll ? {} : { creatorId: userId };
    return this.prisma.videoRoom.findMany({
      where,
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      include: {
        creator: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        _count: { select: { participants: true } },
      },
    });
  }

  async getRoomById(id: string) {
    const room = await this.prisma.videoRoom.findUnique({
      where: { id },
      include: {
        creator: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
      },
    });
    if (!room) throw new NotFoundException('Комната не найдена');
    return room;
  }

  async createRoom(userId: string, dto: CreateVideoRoomDto) {
    return this.prisma.videoRoom.create({
      data: {
        name: this.generateSlug(),
        displayName: dto.displayName,
        description: dto.description,
        maxParticipants: dto.maxParticipants ?? 10,
        isLocked: dto.isLocked ?? false,
        creatorId: userId,
      },
    });
  }

  async updateRoom(
    id: string,
    userId: string,
    canManageAll: boolean,
    dto: UpdateVideoRoomDto,
  ) {
    const room = await this.prisma.videoRoom.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Комната не найдена');
    if (!canManageAll && room.creatorId !== userId) {
      throw new ForbiddenException('Нет прав на редактирование комнаты');
    }
    return this.prisma.videoRoom.update({
      where: { id },
      data: {
        displayName: dto.displayName,
        description: dto.description,
        maxParticipants: dto.maxParticipants,
        isLocked: dto.isLocked,
      },
    });
  }

  async deleteRoom(id: string, userId: string, canManageAll: boolean) {
    const room = await this.prisma.videoRoom.findUnique({ where: { id } });
    if (!room) throw new NotFoundException('Комната не найдена');
    if (!canManageAll && room.creatorId !== userId) {
      throw new ForbiddenException('Нет прав на удаление комнаты');
    }
    await this.prisma.videoRoom.delete({ where: { id } });
    return { ok: true };
  }

  async joinRoom(roomId: string, userId: string, userAgent?: string, ip?: string) {
    const room = await this.prisma.videoRoom.findUnique({
      where: { id: roomId },
      include: { _count: { select: { participants: { where: { leftAt: null } } } } },
    });
    if (!room) throw new NotFoundException('Комната не найдена');
    if (room.isLocked) throw new BadRequestException('Комната закрыта');
    if (
      room._count.participants >= room.maxParticipants &&
      room.creatorId !== userId
    ) {
      throw new BadRequestException('Комната заполнена');
    }

    const existing = await this.prisma.videoParticipant.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });

    if (existing) {
      return this.prisma.videoParticipant.update({
        where: { id: existing.id },
        data: { joinedAt: new Date(), leftAt: null, userAgent, ipAddress: ip },
      });
    }

    return this.prisma.videoParticipant.create({
      data: {
        roomId,
        userId,
        joinedAt: new Date(),
        userAgent,
        ipAddress: ip,
      },
    });
  }

  async leaveRoom(roomId: string, userId: string) {
    const participant = await this.prisma.videoParticipant.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    if (!participant) return { ok: true };
    await this.prisma.videoParticipant.update({
      where: { id: participant.id },
      data: { leftAt: new Date() },
    });
    return { ok: true };
  }
}