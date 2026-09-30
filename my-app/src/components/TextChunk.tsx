import React, { useMemo, useCallback, useState, useRef } from 'react';
import {
  Text,
  StyleSheet,
  View,
  TouchableOpacity,
  ActivityIndicator,
  StyleProp,
  TextStyle,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { parseContentToWords } from '../utils/textParser';
import { normalizeWord } from '../utils/normalizeWord';
import { useSelection } from '../contexts/SelectionContext';

// --- ИНТЕРФЕЙСЫ ---
export interface ThemeConfig {
  type: string;
  bg: [string, string];
  text: string;
  tint: string;
  disabled: string;
  ui_bg: string;
}

export interface ChunkTranslationState {
  isTranslating: boolean;
  text: string | null;
  error: string | null;
}

export type WordData =
  | { type: 'word'; wordIndex: number; text: string }
  | { type: 'space'; text: string };

interface WordProps {
  text: string;
  wordIndex: number;
  onPress: (text: string, wordIndex: number) => void;
  onLongPress: (wordIndex: number) => void;
  knownWords: Set<string>;
  isPhraseSelected: boolean;
}

export interface TextChunkProps {
  content: string;
  onWordPress: (word: string, chunkIndex: number, wordIndex: number) => void;
  style?: StyleProp<TextStyle>;
  chunkIndex: number;
  theme: ThemeConfig;
  onTranslateRequest: () => void;
  translationState?: ChunkTranslationState;
  onSpeak: (text: string, identifier: string | number, languageCode: string) => void;
  speakingIdentifier: string | number | null;
  bookLanguage: string;
  knownWords: Set<string>;
}

// --- Word ---
const Word = React.memo(function Word({
  text,
  wordIndex,
  onPress,
  onLongPress,
  knownWords,
  isPhraseSelected,
}: WordProps) {
  // Нормализация зависит только от text
  const normalized = useMemo(() => normalizeWord(text), [text]);
  const isKnown = normalized !== null && knownWords.has(normalized);

  const handlePress = useCallback(() => {
    onPress(text, wordIndex);
  }, [onPress, text, wordIndex]);

  const handleLongPress = useCallback(() => {
    onLongPress(wordIndex);
  }, [onLongPress, wordIndex]);

  return (
    <Text
      onPress={handlePress}
      onLongPress={handleLongPress}
      style={[isKnown && styles.knownWord, isPhraseSelected && styles.phraseSelectedWord]}
    >
      {text}
    </Text>
  );
});

// --- TextChunk ---
const TextChunk: React.FC<TextChunkProps> = ({
  content,
  onWordPress,
  style,
  chunkIndex,
  theme,
  onTranslateRequest,
  translationState,
  onSpeak,
  speakingIdentifier,
  bookLanguage,
  knownWords,
}) => {
  const words = useMemo<WordData[]>(() => parseContentToWords(content), [content]);

  const { phraseSelection, setPhraseSelection, clearPhraseSelection, wordTapHandledRef } =
    useSelection();

  // Актуальное выделение для обработчиков: сами обработчики остаются стабильными,
  // поэтому Word не перерисовывается из-за смены выделения
  const phraseSelectionRef = useRef(phraseSelection);
  phraseSelectionRef.current = phraseSelection;

  const [isTranslationVisible, setIsTranslationVisible] = useState<boolean>(false);

  const isSpeaking = useMemo(
    () => speakingIdentifier === `chunk-${chunkIndex}`,
    [speakingIdentifier, chunkIndex]
  );

  const handleTranslatePress = useCallback(() => {
    if (!translationState) {
      onTranslateRequest();
    }
    setIsTranslationVisible((prev) => !prev);
  }, [translationState, onTranslateRequest]);

  const handleSpeakPress = useCallback(() => {
    onSpeak(content, `chunk-${chunkIndex}`, bookLanguage);
  }, [onSpeak, content, chunkIndex, bookLanguage]);

  // Текст диапазона слов вместе с пробелами между ними
  const buildPhraseText = useCallback(
    (a: number, b: number): string => {
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);

      const first = words.findIndex((w) => w.type === 'word' && w.wordIndex === lo);
      const last = words.findIndex((w) => w.type === 'word' && w.wordIndex === hi);

      if (first === -1 || last === -1) return '';

      return words
        .slice(first, last + 1)
        .map((w) => w.text)
        .join('')
        .trim();
    },
    [words]
  );

  // Долгое нажатие: начать выделение фразы с этого слова
  const handleWordLongPress = useCallback(
    (wordIndex: number) => {
      wordTapHandledRef.current = true;

      setPhraseSelection({
        start: { chunkIndex, wordIndex },
        end: null,
        text: buildPhraseText(wordIndex, wordIndex),
      });
    },
    [chunkIndex, buildPhraseText, setPhraseSelection, wordTapHandledRef]
  );

  // Обычное нажатие
  const handleWordPress = useCallback(
    (text: string, wordIndex: number) => {
      wordTapHandledRef.current = true;

      const current = phraseSelectionRef.current;

      // 1. Выделения нет: обычный перевод слова
      if (!current) {
        onWordPress(text, chunkIndex, wordIndex);
        return;
      }

      // 2. Выделение в другом чанке: сбрасываем и переводим слово как обычно
      if (current.start.chunkIndex !== chunkIndex) {
        clearPhraseSelection();
        onWordPress(text, chunkIndex, wordIndex);
        return;
      }

      // 3. Повторный тап по начальному слову: отмена выделения
      if (!current.end && current.start.wordIndex === wordIndex) {
        clearPhraseSelection();
        return;
      }

      // 4. Тап по слову в том же чанке: задаём (или меняем) конец диапазона
      setPhraseSelection({
        start: current.start,
        end: { chunkIndex, wordIndex },
        text: buildPhraseText(current.start.wordIndex, wordIndex),
      });
    },
    [
      chunkIndex,
      onWordPress,
      buildPhraseText,
      clearPhraseSelection,
      setPhraseSelection,
      wordTapHandledRef,
    ]
  );

  // Диапазон выделения внутри этого чанка (null, если выделение не здесь)
  const phraseRange = useMemo(() => {
    if (!phraseSelection || phraseSelection.start.chunkIndex !== chunkIndex) {
      return null;
    }

    const startIndex = phraseSelection.start.wordIndex;
    const endIndex = phraseSelection.end ? phraseSelection.end.wordIndex : startIndex;

    return {
      from: Math.min(startIndex, endIndex),
      to: Math.max(startIndex, endIndex),
    };
  }, [phraseSelection, chunkIndex]);

  return (
    <View style={styles.chunkContainer}>
      <View style={styles.originalContentWrapper}>
        <TouchableOpacity onPress={handleSpeakPress} style={styles.actionButton}>
          <Ionicons
            name={isSpeaking ? 'volume-high' : 'volume-medium-outline'}
            size={22}
            color={isSpeaking ? '#3498db' : theme.tint}
          />
        </TouchableOpacity>

        <Text style={[style, styles.textBlock]}>
          {words.map((wordData, mapIndex) => {
            if (wordData.type === 'word') {
              return (
                <Word
                  key={`word-${wordData.wordIndex}`}
                  text={wordData.text}
                  wordIndex={wordData.wordIndex}
                  onPress={handleWordPress}
                  onLongPress={handleWordLongPress}
                  knownWords={knownWords}
                  isPhraseSelected={
                    phraseRange !== null &&
                    wordData.wordIndex >= phraseRange.from &&
                    wordData.wordIndex <= phraseRange.to
                  }
                />
              );
            }

            return <Text key={`space-${mapIndex}`}>{wordData.text}</Text>;
          })}
        </Text>

        <TouchableOpacity onPress={handleTranslatePress} style={styles.actionButton}>
          <Ionicons name="language-outline" size={22} color={theme.tint} />
        </TouchableOpacity>
      </View>

      {isTranslationVisible && translationState ? (
        <View
          style={[
            styles.translationContainer,
            { borderColor: theme.tint, backgroundColor: 'rgba(128, 128, 128, 0.08)' },
          ]}
        >
          {translationState.isTranslating ? (
            <ActivityIndicator color={theme.tint} />
          ) : translationState.error ? (
            <Text style={[styles.translationText, { color: 'red' }]}>
              {translationState.error}
            </Text>
          ) : (
            <Text style={[styles.translationText, { color: theme.text }]}>
              {translationState.text}
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
};

export default React.memo(TextChunk);

const styles = StyleSheet.create({
  knownWord: {
    color: '#3498db',
    textDecorationLine: 'underline',
  },
  phraseSelectedWord: {
    backgroundColor: 'rgba(52, 152, 219, 0.25)',
  },
  chunkContainer: {
    marginBottom: 4,
  },
  originalContentWrapper: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  textBlock: {
    flex: 1,
    marginHorizontal: 8,
  },
  actionButton: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  translationContainer: {
    marginTop: 8,
    padding: 10,
    borderLeftWidth: 2,
    borderRadius: 4,
    marginBottom: 8,
  },
  translationText: {
    fontStyle: 'italic',
    fontSize: 14,
  },
});