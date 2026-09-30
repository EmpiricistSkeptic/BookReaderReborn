const MAX_WORD_LEN = 64;

// Те же символы, что в _APOSTROPHES на бэкенде: ’ ‘ ʼ ` ´
const APOSTROPHES_RE = /[\u2019\u2018\u02BC`\u00B4]/g;
// Пунктуация, символы, пробелы и управляющие символы по краям. Цифры не срезаем.
const EDGE_RE = /^[\p{P}\p{S}\p{Z}\p{C}]+|[\p{P}\p{S}\p{Z}\p{C}]+$/gu;
const WORD_CHAR_RE = /^[\p{L}\p{M}]$/u;

/** Возвращает нормализованное слово или null, если это не ровно одно слово. */
export function normalizeWord(raw: string | null | undefined): string | null {
  if (!raw) return null;

  const core = raw
    .normalize('NFKC')
    .replace(APOSTROPHES_RE, "'")
    .replace(EDGE_RE, '')
    .toLowerCase();

  // [...core] считает кодовые точки, как len() в Python
  if (!core || [...core].length > MAX_WORD_LEN) return null;

  let prevJoiner = false;
  for (const ch of core) {
    if (WORD_CHAR_RE.test(ch)) {
      prevJoiner = false;
    } else if ((ch === "'" || ch === '-') && !prevJoiner) {
      prevJoiner = true;
    } else {
      return null; // пробел, цифра, "a--b", "make—take"
    }
  }
  return core;
}