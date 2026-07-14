import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

const PERMISSIONS = [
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
];

const MODULES = [
  'pos',
  'warehouse',
  'delivery',
  'loyalty',
  'analytics',
  'fiscal',
  'kitchen',
];

async function main() {
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { key: p.key },
      update: {},
      create: p,
    });
  }

  const permissions = await prisma.permission.findMany();
  const allPermissionIds = permissions.map((p) => p.id);

  const org = await prisma.organization.upsert({
    where: { slug: 'demo-cafe' },
    update: {},
    create: {
      name: 'Демо Кафе',
      slug: 'demo-cafe',
      legalName: 'ООО Демо Кафе',
      currency: 'BYN',
      timezone: 'Europe/Minsk',
      email: 'demo@cade.local',
      subscription: {
        create: {
          plan: 'TRIAL',
          status: 'TRIAL',
          trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        },
      },
      modules: {
        create: MODULES.map((moduleKey) => ({ moduleKey, enabled: true })),
      },
    },
  });

  const ownerRole = await prisma.role.upsert({
    where: { organizationId_slug: { organizationId: org.id, slug: 'owner' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Владелец',
      slug: 'owner',
      isSystem: true,
      permissions: {
        create: allPermissionIds.map((permissionId) => ({ permissionId })),
      },
    },
  });

  const cashierPermKeys = ['orders:read', 'orders:write', 'pos:use', 'catalog:read', 'outlets:read'];

  const cashierRole = await prisma.role.upsert({
    where: { organizationId_slug: { organizationId: org.id, slug: 'cashier' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Кассир',
      slug: 'cashier',
      isSystem: true,
      permissions: {
        create: permissions
          .filter((p) => cashierPermKeys.includes(p.key))
          .map((p) => ({ permissionId: p.id })),
      },
    },
  });

  for (const key of cashierPermKeys) {
    const permission = permissions.find((p) => p.key === key);
    if (!permission) continue;
    await prisma.rolePermission.upsert({
      where: {
        roleId_permissionId: { roleId: cashierRole.id, permissionId: permission.id },
      },
      create: { roleId: cashierRole.id, permissionId: permission.id },
      update: {},
    });
  }
  const passwordHash = await bcrypt.hash('demo1234', 12);

  const owner = await prisma.user.upsert({
    where: { organizationId_email: { organizationId: org.id, email: 'owner@demo.local' } },
    update: {},
    create: {
      organizationId: org.id,
      email: 'owner@demo.local',
      passwordHash,
      firstName: 'Иван',
      lastName: 'Владелец',
      isOwner: true,
      roles: { create: [{ roleId: ownerRole.id }] },
    },
  });

  const outlet = await prisma.outlet.upsert({
    where: { id: 'seed-outlet-1' },
    update: {},
    create: {
      id: 'seed-outlet-1',
      organizationId: org.id,
      name: 'Основная точка',
      address: 'г. Минск, ул. Демо, 1',
      warehouse: {
        create: {
          organizationId: org.id,
          name: 'Склад основной',
        },
      },
    },
    include: { warehouse: true },
  });

  let hall = await prisma.hall.findFirst({
    where: { organizationId: org.id, outletId: outlet.id, name: 'Основной зал' },
  });
  if (!hall) {
    hall = await prisma.hall.create({
      data: {
        organizationId: org.id,
        outletId: outlet.id,
        name: 'Основной зал',
        tables: {
          create: [
            { name: 'Стол 1', seats: 4, posX: 100, posY: 100 },
            { name: 'Стол 2', seats: 2, posX: 200, posY: 100 },
          ],
        },
      },
    });
  }

  await prisma.paymentType.createMany({
    data: [
      { organizationId: org.id, name: 'Наличные', code: 'cash', isCash: true },
      { organizationId: org.id, name: 'Карта', code: 'card', isCash: false },
      { organizationId: org.id, name: 'Оплати', code: 'oplati', isCash: false },
    ],
    skipDuplicates: true,
  });

  let category = await prisma.category.findFirst({
    where: { organizationId: org.id, name: 'Напитки' },
  });
  if (!category) {
    category = await prisma.category.create({
      data: {
        organizationId: org.id,
        name: 'Напитки',
      },
    });
  }

  // Placeholder product only if full Excel menu was not imported yet.
  let coffee = await prisma.product.findFirst({
    where: { organizationId: org.id, name: { contains: 'Капучино' } },
  });
  if (!coffee) {
    coffee = await prisma.product.create({
      data: {
        organizationId: org.id,
        categoryId: category.id,
        name: 'Капучино',
        type: 'DISH',
        unit: 'порц',
        costPrice: 2.5,
        prices: {
          create: [{ outletId: outlet.id, price: 5.5 }],
        },
      },
    });
  }

  const bundledMenu = path.join(__dirname, '../../../data/Меню.xlsx');
  const downloadsMenu = path.join(process.env.USERPROFILE || '', 'Downloads', 'Меню.xlsx');
  const menuXlsx = process.env.MENU_XLSX || (fs.existsSync(bundledMenu) ? bundledMenu : downloadsMenu);
  if (fs.existsSync(menuXlsx)) {
    console.log(`Importing full menu from ${menuXlsx}...`);
    const { spawnSync } = await import('child_process');
    const r = spawnSync(
      process.platform === 'win32' ? 'npx.cmd' : 'npx',
      ['tsx', 'prisma/import-menu.ts'],
      { cwd: path.join(__dirname, '..'), stdio: 'inherit', shell: true, env: process.env },
    );
    if (r.status !== 0) console.warn('Menu import failed — keep seed placeholder products');
    coffee =
      (await prisma.product.findFirst({
        where: { organizationId: org.id, name: { contains: 'Капучино' } },
      })) ?? coffee;
  }

  const existingProgram = await prisma.loyaltyProgram.findFirst({
    where: { organizationId: org.id, name: 'Бонусная программа' },
  });
  if (!existingProgram) {
    await prisma.loyaltyProgram.create({
      data: {
        organizationId: org.id,
        name: 'Бонусная программа',
        pointsPerUnit: 1,
        redeemRate: 0.01,
      },
    });
  }

  // Скидочные группы (уровни лояльности с автопереходом по сумме покупок).
  const groupData = [
    { name: 'Базовая', discountPercent: 0, bonusPercent: 3, minTotalSpent: 0, sortOrder: 0 },
    { name: 'Серебро', discountPercent: 5, bonusPercent: 5, minTotalSpent: 300, sortOrder: 1 },
    { name: 'Золото', discountPercent: 10, bonusPercent: 7, minTotalSpent: 1000, sortOrder: 2 },
  ];
  let baseGroupId: string | undefined;
  for (const g of groupData) {
    const existing = await prisma.discountGroup.findFirst({
      where: { organizationId: org.id, name: g.name },
    });
    const group = existing ?? (await prisma.discountGroup.create({ data: { organizationId: org.id, ...g } }));
    if (g.name === 'Серебро') baseGroupId = group.id;
  }

  // Демо-клиент.
  await prisma.customer.upsert({
    where: { organizationId_phone: { organizationId: org.id, phone: '+375291234567' } },
    update: {},
    create: {
      organizationId: org.id,
      name: 'Анна Петрова',
      phone: '+375291234567',
      cardNumber: '1001',
      discountGroupId: baseGroupId,
      bonusBalance: 50,
      totalSpent: 320,
      visitCount: 8,
    },
  });

  // Финансовые счета и статьи.
  const cashAccount = await prisma.financeAccount.findFirst({
    where: { organizationId: org.id, name: 'Касса' },
  });
  if (!cashAccount) {
    await prisma.financeAccount.create({
      data: { organizationId: org.id, name: 'Касса', type: 'CASH', isDefault: true },
    });
    await prisma.financeAccount.create({
      data: { organizationId: org.id, name: 'Расчётный счёт', type: 'BANK' },
    });
  }

  const financeCategories = [
    { name: 'Выручка', kind: 'INCOME' as const, isSystem: true },
    { name: 'Аренда', kind: 'EXPENSE' as const },
    { name: 'Зарплата', kind: 'EXPENSE' as const },
    { name: 'Закупка продуктов', kind: 'EXPENSE' as const },
  ];
  for (const c of financeCategories) {
    const existing = await prisma.financeCategory.findFirst({
      where: { organizationId: org.id, name: c.name },
    });
    if (!existing) {
      await prisma.financeCategory.create({ data: { organizationId: org.id, ...c } });
    }
  }

  console.log('Seed completed:');
  console.log(`  Organization: ${org.name} (${org.slug})`);
  console.log(`  Owner: owner@demo.local / demo1234`);
  console.log(`  Outlet: ${outlet.name}`);
  console.log(`  Hall: ${hall.name}`);
  const productCount = await prisma.product.count({ where: { organizationId: org.id } });
  console.log(`  Products: ${productCount}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
