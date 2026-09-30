
import React, { useMemo, useCallback, useState } from 'react';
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
  onWordPress: (
    word: string,
    chunkIndex: number,
    wordIndex: number
  ) => void;
  chunkIndex: number;
  wordIndex: number;
  knownWords: Set<string>;
}

export interface TextChunkProps {
  content: string;
  onWordPress: (
    word: string,
    chunkIndex: number,
    wordIndex: number
  ) => void;
  style?: StyleProp<TextStyle>;
  chunkIndex: number;
  theme: ThemeConfig;
  onTranslateRequest: () => void;
  translationState?: ChunkTranslationState;
  onSpeak: (
    text: string,
    identifier: string | number,
    languageCode: string
  ) => void;
  speakingIdentifier: string | number | null;
  bookLanguage: string;
  knownWords: Set<string>;
}

// --- Компонент Word ---
const Word: React.FC<WordProps> = React.memo(
  ({
    text,
    onWordPress,
    chunkIndex,
    wordIndex,
    knownWords,
  }) => {
    // Нормализуем текущее слово так же, как на backend
    const normalized = useMemo(
      () => normalizeWord(text),
      [text]
    );

    // Проверяем, переводил ли пользователь это слово раньше
    const isKnown =
      normalized !== null && knownWords.has(normalized);

    const handlePress = useCallback(() => {
      onWordPress(text, chunkIndex, wordIndex);
    }, [
      text,
      chunkIndex,
      wordIndex,
      onWordPress,
    ]);

    return (
      <Text
        onPress={handlePress}
        style={isKnown && styles.knownWord}
      >
        {text}
      </Text>
    );
  }
);

Word.displayName = 'Word';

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
  const words = useMemo<WordData[]>(
    () => parseContentToWords(content),
    [content]
  );

  const [isTranslationVisible, setIsTranslationVisible] =
    useState<boolean>(false);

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
    onSpeak(
      content,
      `chunk-${chunkIndex}`,
      bookLanguage
    );
  }, [
    onSpeak,
    content,
    chunkIndex,
    bookLanguage,
  ]);

  return (
    <View style={styles.chunkContainer}>
      <View style={styles.originalContentWrapper}>
        {/* Кнопка для озвучивания чанка */}
        <TouchableOpacity
          onPress={handleSpeakPress}
          style={styles.actionButton}
        >
          <Ionicons
            name={
              isSpeaking
                ? 'volume-high'
                : 'volume-medium-outline'
            }
            size={22}
            color={
              isSpeaking
                ? '#3498db'
                : theme.tint
            }
          />
        </TouchableOpacity>

        {/* Оригинальный текст */}
        <Text style={[style, styles.textBlock]}>
          {words.map((wordData, mapIndex) => {
            if (wordData.type === 'word') {
              return (
                <Word
                  key={`word-${wordData.wordIndex}`}
                  text={wordData.text}
                  onWordPress={onWordPress}
                  chunkIndex={chunkIndex}
                  wordIndex={wordData.wordIndex}
                  knownWords={knownWords}
                />
              );
            }

            return (
              <Text key={`space-${mapIndex}`}>
                {wordData.text}
              </Text>
            );
          })}
        </Text>

        {/* Кнопка для перевода чанка */}
        <TouchableOpacity
          onPress={handleTranslatePress}
          style={styles.actionButton}
        >
          <Ionicons
            name="language-outline"
            size={22}
            color={theme.tint}
          />
        </TouchableOpacity>
      </View>

      {/* Блок с результатом перевода */}
      {isTranslationVisible && translationState && (
        <View
          style={[
            styles.translationContainer,
            {
              borderColor: theme.tint,
              backgroundColor:
                'rgba(128, 128, 128, 0.08)',
            },
          ]}
        >
          {translationState.isTranslating ? (
            <ActivityIndicator color={theme.tint} />
          ) : translationState.error ? (
            <Text
              style={[
                styles.translationText,
                { color: 'red' },
              ]}
            >
              {translationState.error}
            </Text>
          ) : (
            <Text
              style={[
                styles.translationText,
                { color: theme.text },
              ]}
            >
              {translationState.text}
            </Text>
          )}
        </View>
      )}
    </View>
  );
};

export default React.memo(TextChunk);

const styles = StyleSheet.create({
  // Слово, которое пользователь уже раньше переводил
  knownWord: {
    color: '#3498db',
    textDecorationLine: 'underline',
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

