import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RbacService } from '../../modules/rbac/rbac.service';
import {
  PERMISSIONS_KEY,
  ANY_PERMISSIONS_KEY,
} from '../decorators/permissions.decorator';
import { JwtPayload } from '../decorators/current-user.decorator';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredAll = this.reflector.getAllAndOverride<string[]>(
      PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );
    const requiredAny = this.reflector.getAllAndOverride<string[]>(
      ANY_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!requiredAll?.length && !requiredAny?.length) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    const user = request.user as JwtPayload | undefined;

    if (!user?.sub) {
      throw new ForbiddenException('Пользователь не аутентифицирован');
    }

    if (requiredAll?.length) {
      const ok = await this.rbac.hasAllPermissions(user.sub, requiredAll);
      if (!ok) {
        throw new ForbiddenException(
          `Требуются права: ${requiredAll.join(', ')}`,
        );
      }
    }

    if (requiredAny?.length) {
      const ok = await this.rbac.hasAnyPermission(user.sub, requiredAny);
      if (!ok) {
        throw new ForbiddenException(
          `Требуется одно из прав: ${requiredAny.join(', ')}`,
        );
      }
    }

    return true;
  }
}