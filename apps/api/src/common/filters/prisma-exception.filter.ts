import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Request, Response } from 'express';

@Catch(
  Prisma.PrismaClientKnownRequestError,
  Prisma.PrismaClientValidationError,
  Prisma.PrismaClientUnknownRequestError,
)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const { status, message } = this.resolveError(exception);

    this.logger.error(
      `${request.method} ${request.url} — Prisma error: ${message}`,
      exception instanceof Error ? exception.stack : undefined,
    );

    response.status(status).json({
      statusCode: status,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }

  private resolveError(exception: unknown): {
    status: number;
    message: string;
  } {
    // PrismaClientKnownRequestError — есть код (P2002, P2003, ...)
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.resolveKnownError(exception);
    }

    // PrismaClientUnknownRequestError — часто Postgres-ошибки (например, 23001)
    if (exception instanceof Prisma.PrismaClientUnknownRequestError) {
      return this.resolveUnknownError(exception);
    }

    // PrismaClientValidationError — неверные аргументы запроса
    if (exception instanceof Prisma.PrismaClientValidationError) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: 'Неверные параметры запроса',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Внутренняя ошибка сервера',
    };
  }

  private resolveKnownError(
    error: Prisma.PrismaClientKnownRequestError,
  ): { status: number; message: string } {
    const target = error.meta?.target as string[] | string | undefined;
    const targetStr = Array.isArray(target)
      ? target.join(', ')
      : typeof target === 'string'
        ? target
        : '';

    switch (error.code) {
      case 'P2002':
        return {
          status: HttpStatus.CONFLICT,
          message: targetStr
            ? `Значение поля "${targetStr}" уже занято`
            : 'Такая запись уже существует',
        };

      case 'P2003':
        return {
          status: HttpStatus.CONFLICT,
          message:
            'Нельзя выполнить операцию: на запись ссылаются связанные данные',
        };

      case 'P2014':
        return {
          status: HttpStatus.CONFLICT,
          message:
            'Нельзя выполнить операцию: нарушена обязательная связь между записями',
        };

      case 'P2025':
        return {
          status: HttpStatus.NOT_FOUND,
          message: 'Запись не найдена',
        };

      case 'P2000':
        return {
          status: HttpStatus.BAD_REQUEST,
          message: targetStr
            ? `Значение поля "${targetStr}" слишком длинное`
            : 'Значение поля слишком длинное',
        };

      default:
        return {
          status: HttpStatus.BAD_REQUEST,
          message: `Ошибка базы данных: ${error.code}`,
        };
    }
  }

  private resolveUnknownError(
    error: Prisma.PrismaClientUnknownRequestError,
  ): { status: number; message: string } {
    const msg = error.message ?? '';

    // Postgres restrict_violation
    if (
      msg.includes('violates RESTRICT setting of foreign key') ||
      msg.includes('violates foreign key constraint') ||
      msg.includes('23001')
    ) {
      return {
        status: HttpStatus.CONFLICT,
        message:
          'Нельзя выполнить операцию: на запись ссылаются связанные данные',
      };
    }

    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Внутренняя ошибка базы данных',
    };
  }
}