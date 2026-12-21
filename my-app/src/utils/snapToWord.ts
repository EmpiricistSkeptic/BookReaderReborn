export interface LineBox {
  text: string;
  start: number; // смещение начала строки в content
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WordSpan {
  wordIndex: number;
  text: string;
  start: number;
  end: number;
}

const MIN_TARGET_WIDTH = 40; // минимальная ширина зоны попадания, px
const NARROW = 'iljtfI.,;:!\'"|()[]-';
const WIDE = 'mwMW';

// Грубые относительные ширины символов (нормируются на реальную ширину строки)
const charUnits = (ch: string): number => {
  if (ch === ' ') return 0.6;
  if (NARROW.includes(ch)) return 0.55;
  if (WIDE.includes(ch)) return 1.5;
  if (ch !== ch.toLowerCase()) return 1.2; // заглавные
  return 1;
};

export function findNearestWord(
  lines: LineBox[],
  spans: WordSpan[],
  x: number,
  y: number,
  maxDistance: number
): WordSpan | null {
  // 1. Ближайшая строка по вертикали
  let found: LineBox | null = null;
  let bestV = Infinity;
  for (const l of lines) {
    const dv = y < l.y ? l.y - y : y > l.y + l.height ? y - (l.y + l.height) : 0;
    if (dv < bestV) {
      bestV = dv;
      found = l;
    }
  }
  if (!found || bestV > maxDistance) return null;
  const line = found;

  // 2. Оценка x-координат символов, нормированная на реальную ширину строки
  const text = line.text.replace(/\s+$/, '');
  if (!text) return null;
  const prefix = [0];
  for (let i = 0; i < text.length; i++) prefix.push(prefix[i] + charUnits(text[i]));
  const scale = line.width / prefix[text.length];
  const xAt = (i: number) => line.x + prefix[i] * scale;

  // 3. Ближайшее слово (зона короткого слова расширяется до MIN_TARGET_WIDTH)
  const lineEnd = line.start + text.length;
  let best: WordSpan | null = null;
  let bestDist = Infinity;
  let bestCenterDist = Infinity;

  for (const span of spans) {
    const s = Math.max(span.start, line.start);
    const e = Math.min(span.end, lineEnd);
    if (s >= e) continue;

    let x0 = xAt(s - line.start);
    let x1 = xAt(e - line.start);
    const center = (x0 + x1) / 2;
    if (x1 - x0 < MIN_TARGET_WIDTH) {
      x0 = center - MIN_TARGET_WIDTH / 2;
      x1 = center + MIN_TARGET_WIDTH / 2;
    }

    const dist = x < x0 ? x0 - x : x > x1 ? x - x1 : 0;
    const centerDist = Math.abs(x - center);
    if (dist < bestDist || (dist === bestDist && centerDist < bestCenterDist)) {
      best = span;
      bestDist = dist;
      bestCenterDist = centerDist;
    }
  }

  return bestDist <= maxDistance ? best : null;
}