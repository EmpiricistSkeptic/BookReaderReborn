import React, { useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, NativeSyntheticEvent, TextLayoutEventData } from 'react-native';

// --- ИНТЕРФЕЙСЫ ---
export interface StructuredItem {
  type: 'chunk' | 'paragraph_break' | string;
  originalIndex: number;
  content?: string;
  [key: string]: any;
}

export interface PageStyle {
  width: number;
  height: number;
  fontSize: number;
  lineHeight: number;
}

interface MeasurementItem {
  type: string;
  originalIndex: number;
  start: number;
  end: number;
}

interface NormalizedText {
  text: string;
  starts: number[];
  ends: number[];
}

interface PaginatorProps {
  structuredContent: StructuredItem[];
  pageStyle: PageStyle;
  onPaginated: (pages: StructuredItem[][]) => void;
}

/**
 * Нормализует whitespace для сопоставления текста с TextLayout,
 * сохраняя позиции символов в исходной строке.
 */
const normalizeLayoutText = (input: string): NormalizedText => {
  let text = '';
  const starts: number[] = [];
  const ends: number[] = [];

  let index = 0;
  let inWhitespace = false;
  let whitespaceStart = -1;

  while (index < input.length) {
    const char = input[index];

    if (/\s/.test(char)) {
      if (!inWhitespace) {
        inWhitespace = true;
        whitespaceStart = index;
      }

      index += 1;
      continue;
    }

    if (inWhitespace) {
      text += ' ';
      starts.push(whitespaceStart);
      ends.push(index);
      inWhitespace = false;
      whitespaceStart = -1;
    }

    text += char;
    starts.push(index);
    ends.push(index + 1);

    index += 1;
  }

  if (inWhitespace) {
    text += ' ';
    starts.push(whitespaceStart);
    ends.push(input.length);
  }

  return {
    text,
    starts,
    ends,
  };
};

/**
 * Умный невидимый компонент, который измеряет текст и возвращает
 * массив страниц, где каждая страница - это массив контент-блоков.
 */
const Paginator: React.FC<PaginatorProps> = ({ structuredContent, pageStyle, onPaginated }) => {

  // Создаем "сплющенный" текст для измерения и карту индексов
  const { flatText, measurementMap, normalizedFlatText, normalizedStarts, normalizedEnds } = useMemo(() => {
    let text = '';
    const map: MeasurementItem[] = [];

    structuredContent.forEach((item, index) => {
      const start = text.length;

      // Добавляем маркеры, чтобы точно знать, где начинается и заканчивается каждый блок
      if (item.type === 'chunk' && item.content) {
        text += item.content + ' ';
      } else if (item.type === 'paragraph_break') {
        text += '\n';
      }

      const end = text.length;
      map.push({ type: item.type, originalIndex: index, start, end });
    });

    const normalized = normalizeLayoutText(text);

    return {
      flatText: text,
      measurementMap: map,
      normalizedFlatText: normalized.text,
      normalizedStarts: normalized.starts,
      normalizedEnds: normalized.ends,
    };
  }, [structuredContent]);

  const handleTextLayout = useCallback((event: NativeSyntheticEvent<TextLayoutEventData>) => {
    const { lines } = event.nativeEvent;

    if (!lines || lines.length === 0) {
      onPaginated([]);
      return;
    }

    const pageHeight = pageStyle.height;
    const pages: StructuredItem[][] = [];
    let currentPage: StructuredItem[] = [];
    let currentPageChunks = new Set<number>();
    let startY = lines[0].y;

    // Каждая следующая строка ищется только после предыдущей найденной строки.
    // Это предотвращает ошибочное сопоставление одинаковых фраз
    // с первым совпадением в книге.
    let normalizedSearchCursor = 0;

    lines.forEach(line => {
      const normalizedLine = normalizeLayoutText(line.text).text.trim();

      if (normalizedLine.length === 0) {
        return;
      }

      const normalizedLineStart = normalizedFlatText.indexOf(
        normalizedLine,
        normalizedSearchCursor
      );

      if (normalizedLineStart === -1) {
        console.warn(
          'Paginator: could not locate rendered line in flatText:',
          line.text
        );
        return;
      }

      const normalizedLineEnd =
        normalizedLineStart + normalizedLine.length;

      const lineStart =
        normalizedStarts[normalizedLineStart];

      const lineEnd =
        normalizedEnds[normalizedLineEnd - 1];

      // Сдвигаем курсор вперед, чтобы одинаковый текст
      // в следующем месте книги не сопоставился с первым совпадением.
      normalizedSearchCursor = normalizedLineEnd;

      measurementMap.forEach(chunk => {
        // Если чанк пересекается с отрендеренной строкой
        if (chunk.start < lineEnd && chunk.end > lineStart) {
          // Если чанк еще не был добавлен на эту страницу
          if (!currentPageChunks.has(chunk.originalIndex)) {
            // Проверяем, поместится ли новая строка на страницу
            if ((line.y - startY) + line.height <= pageHeight) {
              currentPage.push(structuredContent[chunk.originalIndex]);
              currentPageChunks.add(chunk.originalIndex);
            } else {
              // Страница заполнена
              if (currentPage.length > 0) {
                pages.push(currentPage);
              }

              // Начинаем новую страницу
              startY = line.y;
              currentPage = [structuredContent[chunk.originalIndex]];
              currentPageChunks = new Set([chunk.originalIndex]);
            }
          }
        }
      });
    });

    if (currentPage.length > 0) {
      pages.push(currentPage);
    }

    onPaginated(pages);
  }, [pageStyle.height, onPaginated, normalizedFlatText, normalizedStarts, normalizedEnds, measurementMap, structuredContent]);

  return (
    <View style={styles.offscreenContainer} pointerEvents="none">
      <Text
        style={{ width: pageStyle.width, fontSize: pageStyle.fontSize, lineHeight: pageStyle.lineHeight }}
        onTextLayout={handleTextLayout}
      >
        {flatText}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  offscreenContainer: {
    position: 'absolute',
    top: 10000,
    left: 10000,
    opacity: 0,
  },
});

export default React.memo(Paginator);
