import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'permissions';
export const ANY_PERMISSIONS_KEY = 'any_permissions';

/**
 * Требует все указанные права (логика AND).
 * @Permissions('forum.topic.create', 'forum.post.create')
 */
export const Permissions = (...permissions: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);

/**
 * Требует хотя бы одно из указанных прав (логика OR).
 * @AnyPermissions('forum.topic.edit.own', 'forum.topic.edit.any')
 */
export const AnyPermissions = (...permissions: string[]) =>
  SetMetadata(ANY_PERMISSIONS_KEY, permissions);