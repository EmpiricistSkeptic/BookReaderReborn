// src/utils/textParser.ts
//
// Делит текст чанка на кликабельные слова и некликабельные "space"-токены.
// Формат результата не изменился, поэтому TextChunk менять не нужно.
//
// Длинное и среднее тире (— и –) визуально отделяются пробелами:
//   "flows—sort of"  ->  "flows — sort of"
// Перед тире ставится неразрывный пробел, чтобы тире не переносилось
// в начало следующей строки; после тире обычный пробел.

export type ParsedWord =
  | { type: "word"; text: string; wordIndex: number }
  | { type: "space"; text: string };

// Слово: буквы, цифры и диакритика. Внутри слова допускаются только
// апостроф и дефис, и только между буквами/цифрами:
//   don't, o’clock, well-known, кто-то, 1990-х
// Всё остальное (пробелы, длинное и среднее тире, запятые, кавычки, скобки)
// становится некликабельным "space"-токеном.
const WORD_RE =
  /[\p{L}\p{N}\p{M}]+(?:['’\-‑][\p{L}\p{N}\p{M}]+)*/gu;

// Тире вместе с уже имеющимися вокруг пробелами
const DASH_RE = /\s*([—–])\s*/g;

const NBSP = " ";

/**
 * Расставляет пробелы вокруг тире внутри некликабельного фрагмента.
 * isFirst: фрагмент в начале чанка (диалог "— Привет"): пробел перед тире не нужен.
 * isLast: фрагмент в конце чанка: пробел после тире не нужен.
 */
function spaceAroundDashes(s: string, isFirst: boolean, isLast: boolean): string {
  if (!/[—–]/.test(s)) return s;

  let result = s.replace(DASH_RE, `${NBSP}$1 `);

  if (isFirst) result = result.replace(new RegExp(`^${NBSP}`), "");
  if (isLast) result = result.replace(/ $/, "");

  return result;
}

export function parseContentToWords(text: string): ParsedWord[] {
  if (!text) return [];

  const result: ParsedWord[] = [];
  let wordCounter = 0;
  let lastIndex = 0;

  for (const match of text.matchAll(WORD_RE)) {
    const start = match.index ?? 0;

    // Всё между предыдущим словом и этим: пробелы, тире, пунктуация
    if (start > lastIndex) {
      result.push({
        type: "space",
        text: spaceAroundDashes(
          text.slice(lastIndex, start),
          lastIndex === 0,
          false
        ),
      });
    }

    result.push({ type: "word", text: match[0], wordIndex: wordCounter++ });
    lastIndex = start + match[0].length;
  }

  if (lastIndex < text.length) {
    result.push({
      type: "space",
      text: spaceAroundDashes(text.slice(lastIndex), lastIndex === 0, true),
    });
  }

  return result;
}