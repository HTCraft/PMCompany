import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Помечает эндпоинт как публичный, отключая глобальный JwtAuthGuard.
 * @Public()
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);