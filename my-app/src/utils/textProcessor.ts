// src/utils/textProcessor.ts

export type StructuredChunk =
  | { type: "chunk"; content: string; originalIndex: number }
  | { type: "paragraph_break"; originalIndex: number };

/* ------------------------------- Настройки -------------------------------- */

// Склеивать кусок с предыдущим, если он начинается с маленькой буквы
const MERGE_LOWERCASE_CONTINUATIONS = true;

// "5 It was morning" -> чанк "5" + чанк "It was morning"
const SPLIT_LEADING_NUMBER = true;

/* ----------------------------- Плейсхолдеры ------------------------------- */

const DOT = "";
const ELLIP = "";

/* ------------------------------- Словари ---------------------------------- */

// Никогда не заканчивают предложение
const TITLES = [
  "Mr", "Mrs", "Ms", "Mx", "Dr", "Prof", "Sr", "Jr", "St", "Mt", "Ft",
  "Gen", "Col", "Capt", "Cmdr", "Lt", "Sgt", "Maj", "Adm", "Rev", "Hon",
  "Gov", "Sen", "Rep", "Pres", "Dept", "Univ", "Bros", "Mme", "Mlle",
  "Jan", "Feb", "Apr", "Aug", "Sep", "Sept", "Oct", "Nov", "Dec",
  "vs", "cf", "ca", "approx",
  // ru / uk
  "ул", "им", "проф", "акад", "тов", "напр", "вул", "пров",
  // de / es / fr
  "Hr", "Fr", "Hrn", "Sra", "Srta", "Dra", "Mlle", "Bd",
];

// Защищаем, только если дальше число
const BEFORE_NUMBER = [
  "Fig", "Figs", "Eq", "Eqs", "Ch", "Sec", "No", "Nos",
  "Vol", "Vols", "p", "pp", "Art", "Ref", "Refs",
  // ru / uk
  "стр", "рис", "табл", "гл", "сс", "ст", "№",
  // de / es / fr
  "Nr", "Kap", "Abb", "S",
];

// Защищаем, только если дальше строчная буква или цифра
const BEFORE_LOWERCASE = ["etc", "Inc", "Ltd", "Co", "Corp", "al", "usw", "bzw", "z\\.B", "d\\.h"];

// Многоточечные сокращения, защищаем всегда
const ALWAYS_PROTECTED_MULTIDOT = [
  "e\\.g", "i\\.e", "a\\.k\\.a", "U\\.S\\.A", "U\\.S", "U\\.K", "U\\.N",
  "E\\.U", "D\\.C", "Ph\\.D", "B\\.A", "M\\.A", "B\\.Sc", "M\\.Sc",
  "M\\.D", "N\\.B", "P\\.S",
];

/* -------------------------------- Regex ----------------------------------- */

const UPPER = "\\p{Lu}";
const LOWER = "\\p{Ll}";
const NOT_LETTER_BEFORE = "(?<![\\p{L}])"; // вместо \b (работает с любыми алфавитами)

const OPENERS = `"“‘'«„(\\[`;
const CLOSERS = `"'”’»“›」』)\\]`;

// Невидимые символы из EPUB/FB2
const INVISIBLE_RE = /[­​-‍⁠﻿]/g;

// Неразрывный дефис -> обычный дефис
const NON_BREAKING_HYPHEN_RE = /‑/g;

// Многоточие: ". . .", "...", "....", ".  .  .", "…"
const ELLIPSIS_RE = /\.(?:[ \t   ]*\.){2,}|…/g;

// После многоточия начинается новое предложение
const SENTENCE_START_AFTER_RE = new RegExp(
  `^[${CLOSERS}]*\\s+[${OPENERS}]?[${UPPER}]`,
  "u"
);

const NUMBERED_LIST_RE = /(^|\n)([ \t]*\d{1,3})\.(?=\s)/g;

// Строка, начинающаяся с маркера списка: "2. Text", "3) Text"
const LIST_ITEM_LINE_RE = /^\d{1,3}[.)]\s+\S/;

const MULTIDOT_RE = new RegExp(
  `${NOT_LETTER_BEFORE}(${ALWAYS_PROTECTED_MULTIDOT.join("|")})\\.(?=\\s)`,
  "gu"
);
const TITLES_RE = new RegExp(
  `${NOT_LETTER_BEFORE}(${TITLES.join("|")})\\.(?=\\s)`,
  "gu"
);
const BEFORE_NUMBER_RE = new RegExp(
  `${NOT_LETTER_BEFORE}(${BEFORE_NUMBER.join("|")})\\.(?=\\s*\\d)`,
  "gu"
);
const BEFORE_LOWERCASE_RE = new RegExp(
  `${NOT_LETTER_BEFORE}(${BEFORE_LOWERCASE.join("|")})\\.(?=\\s+[${LOWER}\\d])`,
  "gu"
);

// a.m., p.m., N.A.T.O.
const GENERIC_ACRONYM_RE = new RegExp(
  `${NOT_LETTER_BEFORE}((?:\\p{L}\\.)+\\p{L})\\.(?=\\s+[${LOWER}])`,
  "gu"
);

// Инициалы: "J. K. Rowling", "А. С. Пушкин" (кроме местоимения "I.")
const INITIALS_RE = new RegExp(
  `(^|[\\s${OPENERS}])((?!I\\.)[${UPPER}])\\.(?=\\s+[${OPENERS}]?[${UPPER}])`,
  "gu"
);

// Граница предложения. Латиница/кириллица требуют пробел после знака,
// CJK ("。！？") пробела не требуют. Группа захватывает всё, split оставит это в результате.
const SPLIT_RE = new RegExp(
  `([.!?\\u2026]+[${CLOSERS}]*\\s+|[。！？]+[${CLOSERS}]*\\s*)`,
  "u"
);

const PUNCTUATION_ONLY_RE = /^[.!?…"'“”‘’«»„)\]\-–—。！？]+$/;
const LOWERCASE_START_RE = new RegExp(`^[${LOWER}]`, "u");
const DASH_LOWER_START_RE = new RegExp(`^[—–-]\\s*[${LOWER}]`, "u"); // "— сказал он."

// Номер главы: "5", "5.", "(5)", "[5]", "IV"
const HEADING_NUMBER_RE = /^[(\[]?(?:\d{1,4}|[IVXLCDM]{1,8})[)\].]?$/;

// "5 It was..." -> ["5", "It was..."]
const LEADING_NUMBER_RE = new RegExp(`^(\\d{1,3})\\s+(?=[${OPENERS}]?[${UPPER}])`, "u");

const WHITESPACE_RE = /\s+/g;

/* ------------------------ Защита / восстановление ------------------------- */

function protectDots(input: string): string {
  let text = input.replace(/[]/g, "");

  // 1. Многоточие
  text = text.replace(ELLIPSIS_RE, (match, offset: number, full: string) => {
    const after = full.slice(offset + match.length);
    const endsSentence = SENTENCE_START_AFTER_RE.test(after);

    if (match === "…") return endsSentence ? match : ELLIP;

    const chars = match.split("");
    const lastDotIndex = chars.lastIndexOf(".");
    return chars
      .map((ch, i) => {
        if (ch !== ".") return ch;
        if (endsSentence && i === lastDotIndex) return ch;
        return DOT;
      })
      .join("");
  });

  // 2. Нумерованные списки
  text = text.replace(NUMBERED_LIST_RE, `$1$2${DOT}`);

  // 3. Известные сокращения
  text = text.replace(MULTIDOT_RE, `$1${DOT}`);
  text = text.replace(TITLES_RE, `$1${DOT}`);
  text = text.replace(BEFORE_NUMBER_RE, `$1${DOT}`);
  text = text.replace(BEFORE_LOWERCASE_RE, `$1${DOT}`);

  // 4. a.m./p.m. и прочие аббревиатуры
  text = text.replace(GENERIC_ACRONYM_RE, `$1${DOT}`);

  // 5. Инициалы (два прохода для "J. K. Rowling")
  text = text.replace(INITIALS_RE, `$1$2${DOT}`);
  text = text.replace(INITIALS_RE, `$1$2${DOT}`);

  return text;
}

function restoreDots(text: string): string {
  return text.replace(//g, ".").replace(//g, "…");
}

/* ------------------------ Разбиение на предложения ------------------------ */

const normalize = (s: string) => s.replace(WHITESPACE_RE, " ").trim();

// Разбивает одну "сплошную" строку (без заголовков-номеров) на предложения
function splitLine(line: string): string[] {
  const parts = protectDots(line).split(SPLIT_RE);
  const raw: string[] = [];

  for (let i = 0; i < parts.length; i += 2) {
    const sentence = normalize(restoreDots((parts[i] ?? "") + (parts[i + 1] ?? "")));
    if (!sentence) continue;

    // Номер главы, слипшийся с началом предложения
    if (SPLIT_LEADING_NUMBER) {
      const m = sentence.match(LEADING_NUMBER_RE);
      if (m) {
        raw.push(m[1]);
        const rest = sentence.slice(m[0].length).trim();
        if (rest) raw.push(rest);
        continue;
      }
    }
    raw.push(sentence);
  }

  // Склейка мусорных кусков с предыдущим предложением
  const merged: string[] = [];
  for (const sentence of raw) {
    const prevIndex = merged.length - 1;

    // Номер главы никогда ни с чем не склеиваем
    const prevIsNumber = prevIndex >= 0 && HEADING_NUMBER_RE.test(merged[prevIndex]);

    if (prevIndex >= 0 && !prevIsNumber) {
      if (PUNCTUATION_ONLY_RE.test(sentence)) {
        merged[prevIndex] += sentence;
        continue;
      }
      if (
        (MERGE_LOWERCASE_CONTINUATIONS && LOWERCASE_START_RE.test(sentence)) ||
        DASH_LOWER_START_RE.test(sentence)
      ) {
        merged[prevIndex] += " " + sentence;
        continue;
      }
    }
    merged.push(sentence);
  }
  return merged;
}

function splitIntoSentences(paragraph: string): string[] {
  const cleaned = paragraph
    .replace(INVISIBLE_RE, "")
    .replace(NON_BREAKING_HYPHEN_RE, "-")
    .trim();
  const lines = cleaned.split(/\r?\n+/).map((l) => l.trim()).filter(Boolean);

  const result: string[] = [];
  let buffer: string[] = []; // обычные строки склеиваем (на случай жёстких переносов)

  const flush = () => {
    if (buffer.length) {
      result.push(...splitLine(buffer.join(" ")));
      buffer = [];
    }
  };

  for (const line of lines) {
    if (HEADING_NUMBER_RE.test(line)) {
      flush();
      result.push(line); // номер главы — отдельный чанк
    } else if (LIST_ITEM_LINE_RE.test(line)) {
      // Пункт списка начинает новый буфер: "2." окажется в начале строки,
      // и NUMBERED_LIST_RE защитит точку, а не приклеит номер к предыдущему пункту.
      flush();
      buffer.push(line);
    } else {
      buffer.push(line);
    }
  }
  flush();

  return result;
}

/* ---------------------------- Основная функция ---------------------------- */

export function processTextToStructuredChunks(
  paragraphs: string[]
): StructuredChunk[] {
  if (!paragraphs.length) return [];

  const structuredData: StructuredChunk[] = [];
  let elementCounter = 0;

  paragraphs.forEach((paragraph) => {
    if (!paragraph.trim()) return;

    splitIntoSentences(paragraph).forEach((sentence) => {
      structuredData.push({
        type: "chunk",
        content: sentence,
        originalIndex: elementCounter++,
      });
    });

    structuredData.push({
      type: "paragraph_break",
      originalIndex: elementCounter++,
    });
  });

  if (structuredData.at(-1)?.type === "paragraph_break") {
    structuredData.pop();
  }

  return structuredData;
}