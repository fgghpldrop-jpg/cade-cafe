/**
 * Parse recipe grams/ml from Excel «состав» and estimate KBJU per portion.
 * Values are typical café references per 100 g / 100 ml (not lab analysis).
 */

export type Macro = { kcal: number; protein: number; fat: number; carbs: number };

export type ParsedLine = { name: string; amount: number; unit: 'g' | 'ml'; key: string };

/** per 100 g or 100 ml */
const REF: Record<string, Macro & { unit: 'g' | 'ml' }> = {
  coffee: { kcal: 35, protein: 1.2, fat: 0.1, carbs: 0.5, unit: 'g' }, // ~3 kcal per 9 g dose
  espresso: { kcal: 2, protein: 0.1, fat: 0, carbs: 0, unit: 'ml' },
  water: { kcal: 0, protein: 0, fat: 0, carbs: 0, unit: 'ml' },
  milk: { kcal: 60, protein: 3.2, fat: 3.2, carbs: 4.7, unit: 'ml' }, // ~3.2%
  cream22: { kcal: 224, protein: 2.5, fat: 22, carbs: 3.5, unit: 'ml' },
  cream_whip: { kcal: 257, protein: 2.2, fat: 25, carbs: 8, unit: 'g' },
  cocoa: { kcal: 228, protein: 19.6, fat: 13.7, carbs: 11.8, unit: 'g' },
  syrup: { kcal: 300, protein: 0, fat: 0, carbs: 75, unit: 'ml' },
  topping: { kcal: 480, protein: 4, fat: 22, carbs: 65, unit: 'g' },
  marshmallow: { kcal: 318, protein: 1.8, fat: 0.2, carbs: 81, unit: 'g' },
  ice_cream: { kcal: 207, protein: 3.5, fat: 11, carbs: 24, unit: 'g' },
  soft_ice: { kcal: 160, protein: 3, fat: 8, carbs: 18, unit: 'g' },
  juice: { kcal: 45, protein: 0.5, fat: 0.1, carbs: 11, unit: 'ml' },
  banana: { kcal: 89, protein: 1.1, fat: 0.3, carbs: 23, unit: 'g' },
  coconut: { kcal: 660, protein: 6.9, fat: 65, carbs: 7, unit: 'g' },
  cookie: { kcal: 480, protein: 5, fat: 20, carbs: 70, unit: 'g' },
  matcha: { kcal: 324, protein: 24, fat: 5, carbs: 44, unit: 'g' },
  tea: { kcal: 1, protein: 0, fat: 0, carbs: 0, unit: 'g' },
  honey: { kcal: 304, protein: 0.3, fat: 0, carbs: 82, unit: 'g' },
  lemon: { kcal: 29, protein: 1.1, fat: 0.3, carbs: 9, unit: 'g' },
  mint: { kcal: 44, protein: 3.3, fat: 0.6, carbs: 8, unit: 'g' },
  orange: { kcal: 47, protein: 0.9, fat: 0.1, carbs: 12, unit: 'g' },
  cheese_foam: { kcal: 180, protein: 4, fat: 14, carbs: 8, unit: 'g' },
  alt_almond: { kcal: 24, protein: 0.6, fat: 1.5, carbs: 2, unit: 'ml' },
  alt_coconut: { kcal: 20, protein: 0.2, fat: 2, carbs: 0.5, unit: 'ml' },
  alt_lactose_free: { kcal: 50, protein: 3.3, fat: 2, carbs: 5, unit: 'ml' },
  soda: { kcal: 42, protein: 0, fat: 0, carbs: 10.6, unit: 'ml' },
  water_bottle: { kcal: 0, protein: 0, fat: 0, carbs: 0, unit: 'ml' },
};

function normalizeLabel(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/ё/g, 'е')
    .replace(/[()%«»"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchKey(label: string): string | null {
  const s = normalizeLabel(label);
  if (!s) return null;
  if (/кофе|эспрессо|doppio|доппио/.test(s)) return 'coffee';
  if (/вода/.test(s)) return 'water';
  if (/безлакт/.test(s)) return 'alt_lactose_free';
  if (/миндал/.test(s) && /молок/.test(s)) return 'alt_almond';
  if (/кокос/.test(s) && /молок/.test(s)) return 'alt_coconut';
  if (/альтернатив|раст\.?\s*молок/.test(s)) return 'alt_almond';
  if (/молок/.test(s)) return 'milk';
  if (/сливк/.test(s) && /взбит/.test(s)) return 'cream_whip';
  if (/сливк/.test(s)) return 'cream22';
  if (/какао/.test(s)) return 'cocoa';
  if (/сироп/.test(s)) return 'syrup';
  if (/топпинг|белый шоколад|шоколадн/.test(s) && !/печ/.test(s)) return 'topping';
  if (/зефир|маршмеллоу|marsh/.test(s)) return 'marshmallow';
  if (/мягк.*морож|soft/.test(s)) return 'soft_ice';
  if (/морож/.test(s)) return 'ice_cream';
  if (/сок/.test(s)) return 'juice';
  if (/банан/.test(s)) return 'banana';
  if (/кокос|струж/.test(s)) return 'coconut';
  if (/орео|печен|крошк|шоколадн.*печ/.test(s)) return 'cookie';
  if (/матча|matcha/.test(s)) return 'matcha';
  if (/чай|улун|масala|масала|гречиш|жасмин|эрл/.test(s)) return 'tea';
  if (/мед|мёд/.test(s)) return 'honey';
  if (/лимон/.test(s)) return 'lemon';
  if (/мят/.test(s)) return 'mint';
  if (/апельсин|грейпфрут|грейпфрукт/.test(s)) return 'orange';
  if (/сырн.*шап|cheese/.test(s)) return 'cheese_foam';
  if (/кола|спрайт|газир|бонаква|soda|напит/.test(s)) return 'soda';
  if (/посып/.test(s)) return 'cookie';
  if (/добавк|топинг/.test(s)) return 'topping';
  return null;
}

/** Extract ingredient amounts from a single-size recipe blob. */
export function parseRecipeLines(text: string): ParsedLine[] {
  if (!text?.trim()) return [];
  const cleaned = text
    .replace(/\r\n/g, '\n')
    .replace(/\\+/g, '\n')
    .replace(/[–—]/g, '-')
    .replace(/,/g, '.');

  const lines: ParsedLine[] = [];
  // Patterns: "кофе 9гр", "Молоко 120 мл", "молоко150мл", "Сироп в асс– 20"
  // Avoid \b — it breaks on Cyrillic in JS.
  const re =
    /([A-Za-zА-Яа-яЁё%.\-\s()]+?)\s*-?\s*(\d+(?:\.\d+)?)\s*(мл|ml|гр|г)(?=$|[\s.,;/\\+\n]|$)/gi;

  let m: RegExpExecArray | null;
  while ((m = re.exec(cleaned)) !== null) {
    let label = m[1].replace(/\d+\s*%/g, '').trim();
    label = label.replace(/^[\s\-–—./\\]+|[\s\-–—./\\]+$/g, '').trim();
    if (!label || label.length > 60) continue;
    const amount = parseFloat(m[2]);
    if (!Number.isFinite(amount) || amount <= 0 || amount > 5000) continue;
    const u = m[3].toLowerCase();
    const unit: 'g' | 'ml' = u.startsWith('мл') || u === 'ml' ? 'ml' : 'g';
    const key = matchKey(label) ?? 'syrup';
    lines.push({ name: label.trim(), amount, unit, key });
  }

  // Fallback denser: "Молоко150мл" without space already covered; "Сливки(22%)-80" without unit → assume ml for cream
  const loose = /(?:сливки[^0-9]{0,20}|молоко[^0-9]{0,10}|какао[^0-9]{0,10}|сироп[^0-9]{0,24})(\d+(?:\.\d+)?)\b/gi;
  let lm: RegExpExecArray | null;
  while ((lm = loose.exec(cleaned)) !== null) {
    const span = cleaned.slice(Math.max(0, lm.index - 2), lm.index + lm[0].length + 4);
    if (/\d+\s*(гр?|г|мл|ml)/i.test(span)) continue; // already caught
    const amount = parseFloat(lm[1]);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const label = lm[0].replace(/\d.*/, '').trim();
    const key = matchKey(label);
    if (!key) continue;
    const unit = key === 'cocoa' || key === 'coffee' ? 'g' : 'ml';
    lines.push({ name: label, amount, unit, key });
  }

  return lines;
}

/** Split multi-size composition into per-size parts (order matches volumes). */
export function splitCompositionParts(raw: string, sizeCount: number): string[] {
  if (!raw?.trim()) return Array.from({ length: sizeCount }, () => '');
  const text = raw.replace(/\r\n/g, '\n').replace(/\\+/g, '\n').trim();

  // Prefer explicit / separators between size recipes
  if (text.includes('/')) {
    const parts = text
      .split('/')
      .map((p) => p.trim())
      .filter((p) => p.length > 0);
    if (parts.length >= sizeCount) return parts.slice(0, sizeCount);
    if (parts.length === 2 && sizeCount === 2) return parts;
  }

  // Blank-line separated blocks
  const blocks = text
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length >= sizeCount) return blocks.slice(0, sizeCount);

  // Same recipe for all sizes
  return Array.from({ length: Math.max(1, sizeCount) }, () => text);
}

export function calcMacros(lines: ParsedLine[]): Macro {
  const out: Macro = { kcal: 0, protein: 0, fat: 0, carbs: 0 };
  for (const line of lines) {
    const ref = REF[line.key];
    if (!ref) continue;
    const factor = line.amount / 100;
    out.kcal += ref.kcal * factor;
    out.protein += ref.protein * factor;
    out.fat += ref.fat * factor;
    out.carbs += ref.carbs * factor;
  }
  return {
    kcal: Math.round(out.kcal),
    protein: Math.round(out.protein * 10) / 10,
    fat: Math.round(out.fat * 10) / 10,
    carbs: Math.round(out.carbs * 10) / 10,
  };
}

/** When composition is just a list of flavors (syrups) — estimate from unit grams. */
export function macrosFromUnitHint(productName: string, unit: string, description: string): Macro | null {
  const u = unit.toLowerCase();
  const amtMatch = u.match(/(\d+(?:[.,]\d+)?)/);
  const amount = amtMatch ? parseFloat(amtMatch[1].replace(',', '.')) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) return null;

  const nameOnly = productName.toLowerCase();
  const descOnly = description.toLowerCase();
  // Only use flavor-list / decoration heuristics — not full drink recipes
  const isDecorationish =
    /сироп|посып|добавк|альтернатив|морож|кола|спрайт|бонаква|сок в асс/.test(nameOnly) ||
    (!/\d+\s*(гр|г|мл)/i.test(description) && /ваниль|карамель|миндаль|топинг|топпинг/.test(descOnly));

  if (!isDecorationish) return null;

  const blob = `${nameOnly} ${descOnly}`;
  let key = 'syrup';
  if (/сироп/.test(blob)) key = 'syrup';
  else if (/посып|орео|крошк/.test(blob)) key = 'cookie';
  else if (/добавк|лимон|мёд|мед|мят/.test(blob)) key = 'honey';
  else if (/молоко|миндал|кокос|безлакт|альтернатив/.test(blob)) {
    key = /миндал/.test(blob) ? 'alt_almond' : /кокос/.test(blob) ? 'alt_coconut' : 'alt_lactose_free';
  } else if (/морож/.test(blob)) key = /мягк/.test(blob) ? 'soft_ice' : 'ice_cream';
  else if (/кола|спрайт|сок|бонаква/.test(blob)) {
    const bottle = productName.match(/0[,.](\d+)/);
    if (bottle) {
      const ml = bottle[1] === '33' ? 330 : bottle[1] === '5' ? 500 : amount;
      return calcMacros([
        {
          name: 'напиток',
          amount: ml,
          unit: 'ml',
          key: /бонаква|негаз/.test(blob) ? 'water' : 'soda',
        },
      ]);
    }
    key = 'soda';
  } else return null;

  const unitKind: 'g' | 'ml' =
    /мл|ml/.test(u) || key.startsWith('alt_') || key === 'syrup' || key === 'soda' || key === 'milk'
      ? 'ml'
      : 'g';
  return calcMacros([{ name: productName, amount, unit: unitKind, key }]);
}

export function formatCompositionReadable(lines: ParsedLine[]): string {
  if (!lines.length) return '';
  return lines
    .map((l) => {
      const u = l.unit === 'ml' ? 'мл' : 'г';
      return `${l.name.replace(/\s+/g, ' ').trim()} ${l.amount} ${u}`;
    })
    .join('\n');
}

export function formatKbju(m: Macro): string {
  return `КБЖУ (на порцию): ${m.kcal} ккал · Б ${m.protein} · Ж ${m.fat} · У ${m.carbs}`;
}

export function buildProductDescription(opts: {
  sizeIndex: number;
  sizeCount: number;
  rawComposition: string;
  productName: string;
  unit: string;
  flavorNote?: string;
}): string {
  const parts = splitCompositionParts(opts.rawComposition, Math.max(1, opts.sizeCount));
  const part = parts[Math.min(opts.sizeIndex, parts.length - 1)] || opts.rawComposition || '';
  const lines = parseRecipeLines(part);
  let macros = lines.length ? calcMacros(lines) : null;
  if (!macros || macros.kcal === 0) {
    macros = macrosFromUnitHint(opts.productName, opts.unit, opts.rawComposition || part);
  }

  const blocks: string[] = [];
  const readable = lines.length ? formatCompositionReadable(lines) : part.trim();
  if (readable) blocks.push(`Состав:\n${readable}`);
  else if (opts.flavorNote || opts.rawComposition.trim()) {
    blocks.push(`Варианты / состав:\n${(opts.flavorNote || opts.rawComposition).trim()}`);
  }
  if (macros && macros.kcal > 0) {
    blocks.push(formatKbju(macros));
    blocks.push('Ориентировочно, по граммовкам рецепта.');
  }
  return blocks.join('\n\n').slice(0, 2000);
}

/** Short one-liner for POS tiles */
export function extractKbjuLine(description: string | null | undefined): string | null {
  if (!description) return null;
  const m = description.match(/КБЖУ[^\n]+/i);
  return m ? m[0].replace('КБЖУ (на порцию): ', '') : null;
}

export function extractCompositionPreview(description: string | null | undefined): string | null {
  if (!description) return null;
  const block = description.match(/Состав:\s*([\s\S]*?)(?:\n\n|$)/i);
  if (!block) {
    const variants = description.match(/Варианты[^:]*:\s*([\s\S]*?)(?:\n\n|$)/i);
    if (variants) return variants[1].replace(/\s+/g, ' ').trim().slice(0, 72);
    return null;
  }
  return block[1]
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 2)
    .join(' · ')
    .slice(0, 80);
}
