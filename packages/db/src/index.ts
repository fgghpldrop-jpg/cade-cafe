export { PrismaClient } from '@prisma/client';
export * from '@prisma/client';
export {
  PERMISSION_CATALOG,
  ROLE_PERMISSION_KEYS,
  SYSTEM_ROLE_LABELS,
  ensurePermissions,
  bootstrapNewOrganization,
} from './org-bootstrap';

import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}
