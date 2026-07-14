import { PrismaClient } from '@prisma/client';

export const PERMISSION_CATALOG = [
  { key: 'org:read', name: 'Просмотр организации', module: 'organization' },
  { key: 'org:write', name: 'Редактирование организации', module: 'organization' },
  { key: 'users:read', name: 'Просмотр сотрудников', module: 'users' },
  { key: 'users:write', name: 'Управление сотрудниками', module: 'users' },
  { key: 'outlets:read', name: 'Просмотр точек продаж', module: 'outlets' },
  { key: 'outlets:write', name: 'Управление точками продаж', module: 'outlets' },
  { key: 'catalog:read', name: 'Просмотр каталога', module: 'catalog' },
  { key: 'catalog:write', name: 'Управление каталогом', module: 'catalog' },
  { key: 'warehouse:read', name: 'Просмотр склада', module: 'warehouse' },
  { key: 'warehouse:write', name: 'Управление складом', module: 'warehouse' },
  { key: 'orders:read', name: 'Просмотр заказов', module: 'orders' },
  { key: 'orders:write', name: 'Управление заказами', module: 'orders' },
  { key: 'pos:use', name: 'Работа на кассе', module: 'pos' },
  { key: 'reports:read', name: 'Просмотр отчётов', module: 'reports' },
  { key: 'delivery:read', name: 'Просмотр доставки', module: 'delivery' },
  { key: 'delivery:write', name: 'Управление доставкой', module: 'delivery' },
  { key: 'integrations:write', name: 'Настройка интеграций', module: 'integrations' },
] as const;

export const ROLE_PERMISSION_KEYS: Record<string, readonly string[]> = {
  owner: PERMISSION_CATALOG.map((p) => p.key),
  admin: PERMISSION_CATALOG.map((p) => p.key),
  manager: [
    'org:read',
    'users:read',
    'outlets:read',
    'outlets:write',
    'catalog:read',
    'catalog:write',
    'warehouse:read',
    'orders:read',
    'orders:write',
    'pos:use',
    'reports:read',
    'delivery:read',
    'delivery:write',
  ],
  cashier: ['orders:read', 'orders:write', 'pos:use', 'catalog:read', 'outlets:read'],
  courier: ['delivery:read', 'delivery:write', 'orders:read'],
  warehouse: ['warehouse:read', 'warehouse:write', 'catalog:read'],
};

export const SYSTEM_ROLE_LABELS: Record<string, string> = {
  owner: 'Владелец',
  admin: 'Администратор',
  manager: 'Менеджер',
  cashier: 'Кассир',
  courier: 'Курьер',
  warehouse: 'Склад',
};

export async function ensurePermissions(prisma: PrismaClient) {
  for (const p of PERMISSION_CATALOG) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: { name: p.name, module: p.module },
      create: p,
    });
  }
  return prisma.permission.findMany();
}

export async function bootstrapNewOrganization(
  prisma: PrismaClient,
  organizationId: string,
  outletName: string,
) {
  const permissions = await ensurePermissions(prisma);
  const byKey = new Map(permissions.map((p) => [p.key, p.id]));

  for (const [slug, keys] of Object.entries(ROLE_PERMISSION_KEYS)) {
    const existing = await prisma.role.findFirst({
      where: { organizationId, slug },
    });
    if (existing) continue;

    await prisma.role.create({
      data: {
        organizationId,
        name: SYSTEM_ROLE_LABELS[slug] ?? slug,
        slug,
        isSystem: true,
        permissions: {
          create: keys
            .map((key) => byKey.get(key))
            .filter(Boolean)
            .map((permissionId) => ({ permissionId: permissionId! })),
        },
      },
    });
  }

  const outletCount = await prisma.outlet.count({ where: { organizationId } });
  if (outletCount === 0) {
    const outlet = await prisma.outlet.create({
      data: {
        organizationId,
        name: outletName,
        warehouse: {
          create: {
            organizationId,
            name: `Склад ${outletName}`,
          },
        },
      },
    });

    const hall = await prisma.hall.create({
      data: {
        organizationId,
        outletId: outlet.id,
        name: 'Зал',
        sortOrder: 0,
      },
    });

    const tableNames = ['1', '2', '3', '4', '5', '6'];
    for (let i = 0; i < tableNames.length; i++) {
      await prisma.table.create({
        data: {
          hallId: hall.id,
          name: tableNames[i],
          seats: 4,
          posX: (i % 3) * 120,
          posY: Math.floor(i / 3) * 100,
        },
      });
    }
  }

  const groupCount = await prisma.discountGroup.count({ where: { organizationId } });
  if (groupCount === 0) {
    const groups = [
      { name: 'Базовая', discountPercent: 0, bonusPercent: 3, minTotalSpent: 0, sortOrder: 0 },
      { name: 'Серебро', discountPercent: 5, bonusPercent: 5, minTotalSpent: 300, sortOrder: 1 },
      { name: 'Золото', discountPercent: 10, bonusPercent: 7, minTotalSpent: 1000, sortOrder: 2 },
    ];
    for (const g of groups) {
      await prisma.discountGroup.create({
        data: { organizationId, ...g },
      });
    }
  }

  const loyaltyCount = await prisma.loyaltyProgram.count({ where: { organizationId } });
  if (loyaltyCount === 0) {
    await prisma.loyaltyProgram.create({
      data: {
        organizationId,
        name: 'Бонусная программа',
        pointsPerUnit: 1,
        redeemRate: 0.01,
      },
    });
  }
}
