/**
 * Import menu from Downloads/Меню.xlsx into demo org catalog.
 * Dual sizes (250/350) → two products. Decorations: larger size = 2× price.
 */
import { loadRootEnv } from './load-env';

loadRootEnv();

import { PrismaClient, Prisma } from '@prisma/client';
import * as path from 'path';
import * as fs from 'fs';
import * as XLSX from 'xlsx';
import { buildProductDescription } from './menu-nutrition';

const prisma = new PrismaClient();

const MENU_PATH =
  process.env.MENU_XLSX ||
  path.join(__dirname, '../../../data/Меню.xlsx');

const FALLBACK_MENU_PATH = path.join(
  process.env.USERPROFILE || '',
  'Downloads',
  'Меню.xlsx',
);

/** Excel turned "3,5" into a date → recover as day.month (EU price). */
function decodeExcelSerialPrice(v: number): number | null {
  if (v <= 100) return Math.round(v * 100) / 100;
  const d = XLSX.SSF.parse_date_code(v);
  if (!d) return null;
  return Math.round((d.d + d.m / 10) * 100) / 100;
}

function parseDualPrices(raw: unknown): number[] {
  if (raw == null || raw === '') return [];
  if (typeof raw === 'number') {
    const one = decodeExcelSerialPrice(raw);
    return one != null && one > 0 ? [one] : [];
  }
  const s = String(raw)
    .replace(/р\.?/gi, '')
    .replace(/\\+/g, '/')
    .replace(/,/g, '.')
    .trim();
  return s
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => parseFloat(p))
    .filter((n) => !Number.isNaN(n) && n > 0 && n < 500);
}

function parseVolumes(raw: unknown): string[] {
  if (raw == null || raw === '') return [];
  const s = String(raw)
    .replace(/\\+/g, '/')
    .replace(/\s+/g, '')
    .trim();
  if (!s) return [];
  if (s.includes('/')) return s.split('/').filter(Boolean);
  return [s];
}

function isCategoryRow(name: string, price: unknown, volume: unknown): boolean {
  const n = name.trim();
  if (!n) return false;
  if (n.endsWith(':')) return true;
  if (/^\d+\.\s/.test(n)) return true;
  if (price == null && (volume == null || volume === '') && n.length < 48) {
    const headers = [
      'выбор зерна',
      'фирменные чаи',
      'авторский кофе',
      'напитки',
      'дополнительно',
    ];
    return headers.some((h) => n.toLowerCase().includes(h));
  }
  return false;
}

function cleanCategoryName(name: string): string {
  return name
    .trim()
    .replace(/^\d+\.\s*/, '')
    .replace(/:+\s*$/, '')
    .trim();
}

function parseCost(raw: unknown): number {
  if (typeof raw === 'number' && raw < 1000) return Math.round(raw * 100) / 100;
  if (typeof raw === 'string') {
    const n = parseFloat(raw.replace(',', '.'));
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

type BuiltProduct = {
  category: string;
  name: string;
  description: string;
  price: number;
  cost: number;
  unit: string;
};

function buildProducts(rows: unknown[][]): BuiltProduct[] {
  let category = 'Общее';
  let inDecorations = false;
  const out: BuiltProduct[] = [];

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] as unknown[];
    if (!row || row.every((c) => c == null || c === '')) continue;

    const nameRaw = row[0] != null ? String(row[0]) : '';
    if (!nameRaw.trim()) continue;

    let volume = row[1];
    let composition = row[2] != null ? String(row[2]).trim() : '';
    const cost = parseCost(row[3]);
    const priceCell = row[4];

    if (isCategoryRow(nameRaw, priceCell, volume)) {
      category = cleanCategoryName(nameRaw);
      inDecorations = /дополнительн|украш/i.test(category);
      continue;
    }

    const prices = parseDualPrices(priceCell);
    if (prices.length === 0) continue;

    // Juice-like rows: ассортимент in «объём», мл in «состав»
    if (
      composition &&
      /^\d/.test(composition) &&
      (volume == null || String(volume).length > 40)
    ) {
      const realVol = composition;
      composition = volume != null ? String(volume).trim() : '';
      volume = realVol;
    }

    // Long text mistakenly in volume (topping description)
    if (typeof volume === 'string' && volume.length > 60) {
      if (!composition) composition = volume;
      volume = null;
    }

    const vols = parseVolumes(volume);
    const name = nameRaw.replace(/\s+/g, ' ').trim();
    const rawComp = composition.replace(/\r\n/g, '\n');

    const niceUnit = (u: string) => {
      const t = (u || 'шт').trim();
      if (/^\d+$/.test(t)) return `${t} мл`;
      return t.slice(0, 32);
    };

    const push = (suffix: string, price: number, unit: string, sizeIndex: number, sizeCount: number) => {
      const fullName = suffix ? `${name} ${suffix}`.trim() : name;
      const unitLabel = niceUnit(unit);
      out.push({
        category,
        name: fullName,
        description: buildProductDescription({
          sizeIndex,
          sizeCount,
          rawComposition: rawComp,
          productName: fullName,
          unit: unitLabel,
          flavorNote: !/\d/.test(rawComp) ? rawComp : undefined,
        }),
        price: Math.round(price * 100) / 100,
        cost,
        unit: unitLabel,
      });
    };

    // Decorations: dual volumes with one base price → 1× / 2× (and 3× for three sizes)
    if (inDecorations) {
      if (prices.length === 1 && vols.length >= 2) {
        const base = prices[0];
        for (let vi = 0; vi < vols.length; vi++) {
          push(vols[vi], base * (vi + 1), vols[vi], vi, vols.length);
        }
        continue;
      }
      if (prices.length > 1) {
        for (let pi = 0; pi < prices.length; pi++) {
          const suffix = vols[pi] ?? (prices.length > 1 ? `${pi + 1}` : '');
          push(suffix, prices[pi], vols[pi] || 'шт', pi, prices.length);
        }
        continue;
      }
      push(vols[0] || '', prices[0], vols[0] || 'шт', 0, 1);
      continue;
    }

    // Regular drinks: pair volumes with prices
    if (prices.length >= 2) {
      for (let j = 0; j < prices.length; j++) {
        const vol = vols[j] || (j === 0 ? 'S' : j === 1 ? 'L' : String(j + 1));
        push(vols.length ? vol : `(${vol})`, prices[j], vols[j] || 'шт', j, prices.length);
      }
      continue;
    }

    if (prices.length === 1 && vols.length >= 2) {
      for (let vi = 0; vi < vols.length; vi++) {
        push(vols[vi], prices[0], vols[vi], vi, vols.length);
      }
      continue;
    }

    push(vols[0] || '', prices[0], vols[0] || 'шт', 0, 1);
  }

  return out;
}

async function resolveTargetOrganization() {
  const slug = process.env.CAFE_ORG_SLUG?.trim();
  if (slug) {
    const org = await prisma.organization.findFirst({ where: { slug } });
    if (!org) throw new Error(`Organization not found: ${slug}`);
    return org;
  }
  const orgs = await prisma.organization.findMany({ orderBy: { createdAt: 'desc' } });
  if (orgs.length === 1) return orgs[0];
  const demo = orgs.find((o) => o.slug === 'demo-cafe');
  if (demo) return demo;
  if (orgs.length > 1) {
    throw new Error('Several organizations in DB — set CAFE_ORG_SLUG in .env');
  }
  return null;
}

async function clearCatalog(organizationId: string) {
  const products = await prisma.product.findMany({
    where: { organizationId },
    select: { id: true },
  });
  const ids = products.map((p) => p.id);
  if (!ids.length) {
    await prisma.category.deleteMany({ where: { organizationId } });
    return;
  }

  await prisma.orderItemModifier.deleteMany({
    where: { orderItem: { productId: { in: ids } } },
  });
  await prisma.orderItem.deleteMany({ where: { productId: { in: ids } } });
  await prisma.productModifierGroup.deleteMany({ where: { productId: { in: ids } } });
  await prisma.productPrice.deleteMany({ where: { productId: { in: ids } } });
  await prisma.recipeItem.deleteMany({
    where: { recipe: { productId: { in: ids } } },
  });
  await prisma.recipe.deleteMany({ where: { productId: { in: ids } } });
  await prisma.stockBalance.deleteMany({ where: { productId: { in: ids } } }).catch(() => undefined);
  await prisma.stockDocumentItem.deleteMany({ where: { productId: { in: ids } } }).catch(() => undefined);
  await prisma.product.deleteMany({ where: { organizationId } });
  await prisma.category.deleteMany({ where: { organizationId } });
}

async function main() {
  const menuFile = fs.existsSync(MENU_PATH)
    ? MENU_PATH
    : fs.existsSync(FALLBACK_MENU_PATH)
      ? FALLBACK_MENU_PATH
      : null;
  if (!menuFile) {
    throw new Error(
      `Menu file not found. Put Меню.xlsx in /data or Downloads, or set MENU_XLSX`,
    );
  }
  console.log(`Menu: ${menuFile}`);

  const wb = XLSX.readFile(menuFile);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json(sheet, {
    header: 1,
    defval: null,
  }) as unknown[][];
  const products = buildProducts(rows);

  console.log(`Parsed ${products.length} products`);
  const byCat = new Map<string, number>();
  for (const p of products) byCat.set(p.category, (byCat.get(p.category) || 0) + 1);
  for (const [c, n] of byCat) console.log(`  ${c}: ${n}`);

  for (const p of products.filter((x) => /дополнительн/i.test(x.category))) {
    console.log(`  [декор] ${p.name} = ${p.price}`);
  }
  const sample = products.find((p) => p.name.includes('Капучино') && p.name.includes('250'));
  if (sample) console.log('\nSample Капучино 250:\n', sample.description);

  const org = await resolveTargetOrganization();
  if (!org) throw new Error('Organization not found — register in Admin or set CAFE_ORG_SLUG');

  const outlet = await prisma.outlet.findFirst({ where: { organizationId: org.id } });
  if (!outlet) throw new Error('No outlet for demo-cafe');

  await clearCatalog(org.id);

  const catMap = new Map<string, string>();
  let sort = 0;
  for (const p of products) {
    if (!catMap.has(p.category)) {
      const cat = await prisma.category.create({
        data: {
          organizationId: org.id,
          name: p.category,
          sortOrder: sort++,
        },
      });
      catMap.set(p.category, cat.id);
    }
  }

  let created = 0;
  for (const p of products) {
    await prisma.product.create({
      data: {
        organizationId: org.id,
        categoryId: catMap.get(p.category),
        name: p.name,
        description: p.description || null,
        type: 'DISH',
        unit: p.unit,
        costPrice: new Prisma.Decimal(p.cost),
        isActive: true,
        prices: {
          create: [
            { outletId: null, price: new Prisma.Decimal(p.price) },
            { outletId: outlet.id, price: new Prisma.Decimal(p.price) },
          ],
        },
      },
    });
    created++;
  }

  console.log(`Imported ${created} products / ${catMap.size} categories → ${org.slug}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
