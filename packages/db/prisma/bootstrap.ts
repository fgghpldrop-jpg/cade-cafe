/**
 * First-run DB bootstrap: permissions catalog + schema migrations.
 * Safe to run on every start (idempotent).
 */
import { loadRootEnv } from './load-env';

loadRootEnv();

import { PrismaClient } from '@prisma/client';
import { ensurePermissions } from '../src/org-bootstrap';

const prisma = new PrismaClient();

async function main() {
  console.log('Bootstrap: permissions catalog...');
  const perms = await ensurePermissions(prisma);
  console.log(`  ${perms.length} permissions OK`);

  const orgs = await prisma.organization.count();
  console.log(`Organizations in DB: ${orgs}`);

  const incomplete = await prisma.organization.findMany({
    where: { outlets: { none: {} } },
    select: { id: true, name: true, slug: true },
  });
  for (const org of incomplete) {
    console.log(`  Repair bootstrap for ${org.slug}...`);
    const { bootstrapNewOrganization } = await import('../src/org-bootstrap');
    await bootstrapNewOrganization(prisma, org.id, org.name);
  }
  if (incomplete.length) console.log(`  Repaired ${incomplete.length} organization(s)`);

  console.log('Bootstrap complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
