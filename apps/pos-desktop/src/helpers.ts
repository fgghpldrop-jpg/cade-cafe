import type { CartItem, Product } from './types';

export function num(v: number | string | null | undefined): number {
  return Number(v ?? 0);
}

export function fmt(v: number): string {
  return v.toFixed(2);
}

export function cartItemKey(productId: string, modifierIds: string[]): string {
  return `${productId}:${[...modifierIds].sort().join(',')}`;
}

export function cartItemTotal(item: CartItem): number {
  const mods = item.modifiers.reduce((s, m) => s + m.price, 0);
  return (item.unitPrice + mods) * item.quantity;
}

export function productPrice(p: Product): number {
  return num(p.prices[0]?.price);
}

/** Split "Капучино 250" / "Сироп 10гр" into base name + size chip. */
export function splitProductLabel(
  name: string,
  unit?: string | null,
): { base: string; size: string | null } {
  const u = (unit || '').trim();
  if (u && u !== 'шт') {
    const escaped = u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const withoutUnit = name.replace(new RegExp(`\\s*${escaped}\\s*$`, 'i'), '').trim();
    if (withoutUnit && withoutUnit !== name) return { base: withoutUnit, size: u };
    const numPart = u.match(/^(\d+)/)?.[1];
    if (numPart) {
      const stripped = name
        .replace(new RegExp(`\\s*${numPart}\\s*(мл|гр?|г)?\\s*$`, 'i'), '')
        .trim();
      if (stripped && stripped !== name) return { base: stripped, size: u };
    }
  }
  const m = name.match(/^(.*?)[\s]*(\d+(?:[.,]\d+)?\s*(?:мл|гр?|г|шарик\w*)?|\d+\/\d+)\s*$/i);
  if (m && m[1].trim().length >= 2) return { base: m[1].trim(), size: m[2].trim() };
  return { base: name, size: u && u !== 'шт' ? u : null };
}

export function extractKbjuShort(description?: string | null): string | null {
  if (!description) return null;
  const m = description.match(/(\d+)\s*ккал[^.\n]*/i);
  return m ? m[0].replace(/\s+/g, ' ').trim() : null;
}

export function extractCompositionPreview(description?: string | null): string | null {
  if (!description) return null;
  const block = description.match(/Состав:\s*([\s\S]*?)(?:\n\n|КБЖУ|$)/i);
  if (block) {
    return block[1]
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(' · ')
      .slice(0, 72);
  }
  const variants = description.match(/Варианты[^:]*:\s*([\s\S]*?)(?:\n\n|КБЖУ|$)/i);
  if (variants) return variants[1].replace(/\s+/g, ' ').trim().slice(0, 72);
  return null;
}

export function productSearchBlob(p: Product): string {
  return [p.name, p.unit, p.description, p.barcode, p.category?.name]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function sortProductsForCashier(a: Product, b: Product): number {
  const catA = a.category?.sortOrder ?? 999;
  const catB = b.category?.sortOrder ?? 999;
  if (catA !== catB) return catA - catB;
  const la = splitProductLabel(a.name, a.unit);
  const lb = splitProductLabel(b.name, b.unit);
  const byName = la.base.localeCompare(lb.base, 'ru');
  if (byName !== 0) return byName;
  const na = parseFloat((la.size || '').replace(',', '.')) || 0;
  const nb = parseFloat((lb.size || '').replace(',', '.')) || 0;
  if (na !== nb) return na - nb;
  return a.name.localeCompare(b.name, 'ru');
}

/** Mirrors AI-SPEC §3.2 / §3.3 amountDue for POS preview. */
export interface PromoDiscount {
  promoCode?: string | null;
  type: string;
  value: number | string;
  isActive?: boolean;
}

export interface PayPreview {
  subtotal: number;
  discountAmount: number;
  saleTotal: number;
  bonusSpent: number;
  amountDue: number;
}

export function computePayPreview(opts: {
  subtotal: number;
  discountCode?: string;
  discounts?: PromoDiscount[];
  customer?: {
    bonusBalance?: number;
    discountPercent?: number | string | null;
    discountGroup?: {
      discountPercent?: number | string | null;
      bonusPercent?: number | string | null;
      allowBonusPayment?: boolean;
    } | null;
  } | null;
  bonusToRedeem?: number;
}): PayPreview {
  const subtotal = Math.max(0, opts.subtotal);
  let discountAmount = 0;
  const code = opts.discountCode?.trim();
  if (code && opts.discounts?.length) {
    const d = opts.discounts.find(
      (x) => x.isActive !== false && (x.promoCode || '').toLowerCase() === code.toLowerCase(),
    );
    if (d) {
      const value = num(d.value);
      discountAmount = d.type === 'PERCENT' ? (subtotal * value) / 100 : value;
    }
  }
  if (opts.customer) {
    const pct =
      num(opts.customer.discountPercent) ||
      num(opts.customer.discountGroup?.discountPercent) ||
      0;
    if (pct > 0) {
      discountAmount += ((subtotal - discountAmount) * pct) / 100;
    }
  }
  const saleTotal = Math.max(0, subtotal - discountAmount);
  const allowBonus = opts.customer?.discountGroup?.allowBonusPayment ?? true;
  const want = Math.max(0, Math.floor(opts.bonusToRedeem || 0));
  const bonusSpent = allowBonus
    ? Math.max(0, Math.min(want, opts.customer?.bonusBalance ?? 0, Math.floor(saleTotal)))
    : 0;
  const amountDue = Math.round((saleTotal - bonusSpent) * 100) / 100;
  return {
    subtotal,
    discountAmount: Math.round(discountAmount * 100) / 100,
    saleTotal: Math.round(saleTotal * 100) / 100,
    bonusSpent,
    amountDue,
  };
}

export function parseApiError(e: unknown): string {
  if (!(e instanceof Error)) return String(e);
  try {
    const parsed = JSON.parse(e.message) as { message?: string | string[] };
    if (Array.isArray(parsed.message)) return parsed.message.join('; ');
    if (typeof parsed.message === 'string') return parsed.message;
  } catch {
    /* plain text */
  }
  return e.message;
}
