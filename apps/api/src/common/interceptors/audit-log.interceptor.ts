import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { Prisma } from '@cade/db';
import { PrismaService } from '../../prisma/prisma.service';
import { JwtPayload } from '../decorators/current-user.decorator';

export const AUDIT_ACTION_KEY = 'auditAction';

export const AuditAction = (action: string, entity: string) =>
  SetMetadata(AUDIT_ACTION_KEY, { action, entity });

@Injectable()
export class AuditLogInterceptor implements NestInterceptor {
  constructor(
    private prisma: PrismaService,
    private reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<{ action: string; entity: string }>(
      AUDIT_ACTION_KEY,
      context.getHandler(),
    );

    if (!meta) return next.handle();

    const req = context.switchToHttp().getRequest<{
      user?: JwtPayload;
      body?: unknown;
      params?: Record<string, string>;
    }>();
    const user = req.user;

    return next.handle().pipe(
      tap(async (result: unknown) => {
        if (!user?.organizationId) return;

        const entityId =
          (result as { id?: string })?.id ?? req.params?.id ?? undefined;

        await this.prisma.auditLog
          .create({
            data: {
              organizationId: user.organizationId,
              userId: user.sub,
              action: meta.action,
              entity: meta.entity,
              entityId,
              metadata: {
                body: req.body,
                resultId: entityId,
              } as Prisma.InputJsonValue,
            },
          })
          .catch(() => undefined);
      }),
    );
  }
}
