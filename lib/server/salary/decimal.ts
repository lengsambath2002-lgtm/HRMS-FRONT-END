/**
 * Minimal java.math.BigDecimal for the salary calculations: exact decimal values (unscaled bigint + scale),
 * multiply, divide and setScale with RoundingMode.HALF_UP. Values here are non-negative, but signs are handled.
 */
export interface Dec {
  v: bigint;
  s: number;
}

const TEN = BigInt(10);
function pow10(n: number): bigint {
  let r = BigInt(1);
  for (let i = 0; i < n; i++) r *= TEN;
  return r;
}

/** new BigDecimal(String): "400", "400.50", "1e3", "+4.5". Null when not a number. */
export function parseDec(str: string): Dec | null {
  const m = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(str);
  if (!m || (m[2] === '' && (m[3] ?? '') === '')) return null;
  const sign = m[1] === '-' ? -BigInt(1) : BigInt(1);
  const frac = m[3] ?? '';
  let v = BigInt((m[2] || '0') + frac) * sign;
  let s = frac.length - (m[4] ? Number(m[4]) : 0);
  if (s < 0) {
    v = v * pow10(-s);
    s = 0;
  }
  return { v, s };
}

/** BigDecimal.valueOf(double): uses the double's shortest decimal text. */
export function decOfNumber(n: number): Dec {
  return parseDec(String(n))!;
}

/** Rounds n / d (bigints, d > 0 or < 0) half up (away from zero on .5). */
function divHalfUp(n: bigint, d: bigint): bigint {
  const neg = n < BigInt(0) !== d < BigInt(0);
  const an = n < BigInt(0) ? -n : n;
  const ad = d < BigInt(0) ? -d : d;
  let q = an / ad;
  const r = an % ad;
  if (r * BigInt(2) >= ad) q += BigInt(1);
  return neg ? -q : q;
}

export function setScale(a: Dec, scale: number): Dec {
  if (scale >= a.s) return { v: a.v * pow10(scale - a.s), s: scale };
  return { v: divHalfUp(a.v, pow10(a.s - scale)), s: scale };
}

export const mul = (a: Dec, b: Dec): Dec => ({ v: a.v * b.v, s: a.s + b.s });
export const add = (a: Dec, b: Dec): Dec => {
  const s = Math.max(a.s, b.s);
  return { v: setScale(a, s).v + setScale(b, s).v, s };
};

/** a.divide(b, scale, HALF_UP) */
export function div(a: Dec, b: Dec, scale: number): Dec {
  // a/b = (a.v / 10^a.s) / (b.v / 10^b.s); result unscaled = a.v * 10^(scale + b.s - a.s) / b.v
  const shift = scale + b.s - a.s;
  const n = shift >= 0 ? a.v * pow10(shift) : a.v;
  const d = shift >= 0 ? b.v : b.v * pow10(-shift);
  return { v: divHalfUp(n, d), s: scale };
}

export const compareToZero = (a: Dec) =>
  a.v > BigInt(0) ? 1 : a.v < BigInt(0) ? -1 : 0;

export function toNumber(a: Dec): number {
  return Number(toPlainString(a));
}

export function toPlainString(a: Dec): string {
  const neg = a.v < BigInt(0);
  let digits = (neg ? -a.v : a.v).toString();
  if (a.s > 0) {
    digits = digits.padStart(a.s + 1, '0');
    digits =
      digits.slice(0, digits.length - a.s) +
      '.' +
      digits.slice(digits.length - a.s);
  }
  return (neg ? '-' : '') + digits;
}

/** BigDecimal.valueOf(value).setScale(2, HALF_UP).doubleValue() */
export const round2 = (value: number) =>
  toNumber(setScale(decOfNumber(value), 2));
