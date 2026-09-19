import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'roles';

/**
 * Требует хотя бы одну из указанных ролей.
 * @Roles('admin', 'moderator')
 */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);