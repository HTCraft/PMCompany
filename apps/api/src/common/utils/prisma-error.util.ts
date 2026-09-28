import { Prisma } from '@prisma/client';

/**
 * Проверяет, является ли ошибка известной ошибкой Prisma с указанным кодом.
 * Например: isPrismaError(e, 'P2002') — нарушение уникальности.
 */
export function isPrismaError(
  error: unknown,
  code: string,
): error is Prisma.PrismaClientKnownRequestError {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === code
  );
}

/**
 * Проверяет, является ли ошибка нарушением целостности внешних ключей.
 *
 * Ловит два случая:
 * 1. Prisma P2003 — foreign key constraint failed.
 * 2. Postgres-код 23001 — restrict_violation (onDelete: Restrict).
 *    Prisma классифицирует такие ошибки как PrismaClientUnknownRequestError,
 *    поэтому P2003 не срабатывает.
 */
export function isForeignKeyViolation(error: unknown): boolean {
  // Случай 1: Prisma P2003
  if (isPrismaError(error, 'P2003')) {
    return true;
  }

  // Случай 2: PrismaClientUnknownRequestError с Postgres-кодом 23001
  if (error instanceof Error) {
    const message = error.message ?? '';

    // Postgres: "update or delete on table ... violates RESTRICT setting of foreign key"
    if (message.includes('violates RESTRICT setting of foreign key')) {
      return true;
    }

    // Postgres: код 23001 в тексте ошибки (для надёжности)
    if (message.includes('23001')) {
      return true;
    }

    // Postgres: "violates foreign key constraint"
    if (message.includes('violates foreign key constraint')) {
      return true;
    }
  }

  return false;
}
