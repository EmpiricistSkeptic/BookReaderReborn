import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  Animated,
  StatusBar,
  Dimensions,
  ListRenderItemInfo,
  GestureResponderEvent,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Speech from 'expo-speech';
import BottomSheet from '@gorhom/bottom-sheet';

import { apiRequest } from '../services/apiService';
import TranslationBottomSheet, { TranslationResult, TextAnalysis, ChunkTranslationState, ThemeConfig } from '../components/TranslationBottomSheet';
import { processTextToStructuredChunks } from '../utils/textProcessor';
import { normalizeWord } from '../utils/normalizeWord';
import BookPage from '../components/BookPage';
import Paginator, { StructuredItem, PageStyle } from '../components/Paginator';
import ReadingStatsModal from '../components/ReadingStatsModal';
import { useReadingStats } from '../hooks/useReadingStats';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import { useAuth } from '../contexts/AuthContext';

import { useSelection } from '../contexts/SelectionContext';
import { useAppAlert } from '../components/AppAlert';

// --- Константы ---
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const TAP_TIME_THRESHOLD = 250;
const TAP_POS_THRESHOLD = 10;
const PROGRESS_SAVE_DEBOUNCE_MS = 1500;
const SETTINGS_SAVE_DEBOUNCE_MS = 1000;

export type ThemeName = 'light' | 'sepia' | 'dark';

const themes: Record<ThemeName, ThemeConfig> = {
  light: { type: 'color', bg: ['#f5f5f5', '#e8e8e8'], text: '#2c3e50', tint: '#34495e', disabled: '#b0b9c1', ui_bg: 'rgba(255, 255, 255, 0.95)' },
  sepia: { type: 'color', bg: ['#f4ecd8', '#e9dec7'], text: '#5b4636', tint: '#7b6656', disabled: '#ab9a8e', ui_bg: 'rgba(244, 236, 216, 0.95)' },
  dark: { type: 'color', bg: ['#2c3e50', '#212f3c'], text: '#ecf0f1', tint: '#bdc3c7', disabled: '#7f8c8d', ui_bg: 'rgba(44, 62, 80, 0.95)' },
};

type Page = StructuredItem[];

const MAX_TRANSLATION_CONTEXT_LENGTH = 1000;

const getSelectionContext = (
  structuredContent: StructuredItem[],
  chunkIndex: number
): string => {
  const chunk = structuredContent.find(
    (item) =>
      item.type === 'chunk' &&
      item.originalIndex === chunkIndex
  );

  const context = chunk?.content?.trim() ?? '';

  if (!context) return '';

  if (context.length > MAX_TRANSLATION_CONTEXT_LENGTH) {
    console.warn(
      'Translation context exceeds the allowed length:',
      context.length
    );
    return '';
  }

  return context;
};

interface ChapterInfo {
  id: number | string;
  title: string;
  content: string[];
  book_language?: string;
  total_pages?: number;
  [key: string]: unknown;
}

interface ChapterResponse {
  chapter: ChapterInfo;
  total_chapters: number;
  [key: string]: unknown;
}

interface UserProfileSettings {
  reading_theme?: ThemeName;
  reading_font_size?: number;
  [key: string]: unknown;
}

type BookReaderScreenProps = NativeStackScreenProps<RootStackParamList, 'BookReader'>;

interface ReadingPositionSnapshot {
  anchorOriginalIndex: number | null;
  progress: number;
}

const BookReaderScreen: React.FC<BookReaderScreenProps> = ({ route, navigation }) => {
  const { user } = useAuth();
  const { showAppAlert, appAlert } = useAppAlert();
  const { bookId, initialChapterOrder, initialLastReadPage = 1 } = route.params;
  const { phraseSelection, clearPhraseSelection, wordTapHandledRef } = useSelection();
  const { stats: readingStats, recordWordClick } = useReadingStats(bookId);
  const [statsModalVisible, setStatsModalVisible] = useState<boolean>(false);

  // --- Состояния ---
  const [chapterData, setChapterData] = useState<ChapterResponse | null>(null);
  const [structuredContent, setStructuredContent] = useState<StructuredItem[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [currentOrder, setCurrentOrder] = useState<number>(initialChapterOrder);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPaginating, setIsPaginating] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [controlsVisible, setControlsVisible] = useState<boolean>(true);
  const [theme, setTheme] = useState<ThemeName>('light');
  const [fontSize, setFontSize] = useState<number>(16);
  const lineHeight = useMemo(() => fontSize * 1.6, [fontSize]);
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [translationResult, setTranslationResult] = useState<TranslationResult | null>(null);
  const [textAnalysis, setTextAnalysis] = useState<TextAnalysis | null>(null);
  const [isLoadingAnalysis, setIsLoadingAnalysis] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [chunkTranslations, setChunkTranslations] = useState<Record<number, ChunkTranslationState>>({});
  const [translationService, setTranslationService] = useState<'microsoft' | 'deepl' | 'deepseek'>('deepseek');
  const [speakingIdentifier, setSpeakingIdentifier] = useState<string | null>(null);
  const [knownWords, setKnownWords] = useState<Set<string>>(() => new Set());
  const [translatedPhraseText, setTranslatedPhraseText] = useState<string | null>(null);

  // --- Рефы ---
  const flatListRef = useRef<FlatList<Page>>(null);
  const controlsOpacity = useRef(new Animated.Value(1)).current;
  const bottomSheetRef = useRef<BottomSheet>(null);
  const touchStartTimestamp = useRef<number>(0);
  const touchStartPosition = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isInitialChapterLoad = useRef<boolean>(true);
  const pendingPositionRestoreRef = useRef<ReadingPositionSnapshot | null>(null);
  const debounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressToSaveRef = useRef<{ order: number; page: number }>({ order: currentOrder, page: currentPage });
  const settingsDebounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstOpenRef = useRef<boolean>(true);
  const analysisRequestVersionRef = useRef<number>(0);
  const analysisRequestInFlightRef = useRef<boolean>(false);

  useEffect(() => {
    const loadSettings = async () => {
      try {
        const savedTheme = await AsyncStorage.getItem('reading_theme');
        const savedFontSize = await AsyncStorage.getItem('reading_font_size');
        if (savedTheme) setTheme(savedTheme as ThemeName);
        if (savedFontSize) setFontSize(parseInt(savedFontSize, 10));

        if (user?.id) {
          const profile = (await apiRequest(`/profile/${user.id}/`)) as UserProfileSettings;
          if (profile.reading_theme && profile.reading_theme !== savedTheme) {
            setTheme(profile.reading_theme);
            await AsyncStorage.setItem('reading_theme', profile.reading_theme);
          }
          if (profile.reading_font_size && profile.reading_font_size !== parseInt(savedFontSize ?? '', 10)) {
            setFontSize(profile.reading_font_size);
            await AsyncStorage.setItem('reading_font_size', String(profile.reading_font_size));
          }
        }
      } catch (error) {
        console.error('Failed to load user settings:', error);
      }
    };

    loadSettings();
    fetchChapter(initialChapterOrder);

    return () => {
      Speech.stop();
      analysisRequestVersionRef.current += 1;
      analysisRequestInFlightRef.current = false;
      if (settingsDebounceTimeoutRef.current) {
        clearTimeout(settingsDebounceTimeoutRef.current);
      }
    };
  }, []);

  // Ранее переведённые слова: один запрос на книгу
  useEffect(() => {
    let cancelled = false;

    setKnownWords(new Set());

    const loadKnownWords = async () => {
      try {
        const words = (await apiRequest(
          `/translations/known-words/?book_id=${bookId}`
        )) as string[];

        if (cancelled || !Array.isArray(words)) return;

        // Объединяем, а не заменяем: слово, переведённое до прихода ответа, не потеряется
        setKnownWords((prev) => {
          const next = new Set(prev);
          words.forEach((word) => next.add(word));
          return next;
        });
      } catch (error) {
        console.warn('Failed to load known words:', error);
      }
    };

    loadKnownWords();

    return () => {
      cancelled = true;
    };
  }, [bookId]);

  const addKnownWord = useCallback((raw: string) => {
    const normalized = normalizeWord(raw);
    if (!normalized) return;

    setKnownWords((prev) => {
      if (prev.has(normalized)) return prev;
      const next = new Set(prev);
      next.add(normalized);
      return next;
    });
  }, []);

  const fetchChapter = useCallback(
    async (order: number): Promise<boolean> => {
      Speech.stop();
      setSpeakingIdentifier(null);
      clearPhraseSelection();

      setLoading(true);
      isInitialChapterLoad.current = true;
      pendingPositionRestoreRef.current = null;
      setStructuredContent([]);
      setPages([]);
      setChunkTranslations({});
      try {
        const data = (await apiRequest(`/books/${bookId}/chapter_content/?chapter=${order}`)) as ChapterResponse;
        const processedContent = processTextToStructuredChunks(data.chapter.content) as StructuredItem[];
        console.log(
          '=== PUNCTUATION IN PROCESSED CONTENT ===',
          processedContent
            .filter(
              (item) =>
                item.type === 'chunk' &&
                !!item.content &&
                /^[.!?]+$/.test(item.content.trim())
            )
            .map((item) => ({
              originalIndex: item.originalIndex,
              type: item.type,
              content: item.content,
            }))
        );

        setStructuredContent(processedContent);
        setChapterData(data);
        setCurrentOrder(order);
        setCurrentPage(1);
        setIsPaginating(true);
        return true;
      } catch (e) {
        showAppAlert({
          title: 'Error',
          message: `Failed to load chapter ${order}.`,
          type: 'error',
        });
        return false;
      } finally {
        setLoading(false);
      }
    },
    [bookId, clearPhraseSelection, showAppAlert]
  );

  useEffect(() => {
    Animated.timing(controlsOpacity, { toValue: controlsVisible ? 1 : 0, duration: 300, useNativeDriver: true }).start();
  }, [controlsVisible, controlsOpacity]);

  const saveProgress = useCallback(
    async (order: number, page: number) => {
      if (!order || !page || page <= 0) return;
      try {
        await apiRequest(`/books/${bookId}/update_progress/`, 'POST', {
          chapter_order: order,
          last_read_page: page,
        });
      } catch (e: any) {
        console.error(`Failed to save progress: ${e.message}`);
      }
    },
    [bookId]
  );

  const saveSettings = useCallback(
    async (settings: UserProfileSettings) => {
      if (!user?.id) return;
      try {
        await apiRequest(`/profile/${user.id}/`, 'PATCH', settings);
      } catch (error) {
        console.error('Failed to save settings to server:', error);
      }
    },
    [user]
  );

  const handleThemeChange = useCallback(
    async (newTheme: ThemeName) => {
      if (newTheme === theme) return;

      setTheme(newTheme);
      await AsyncStorage.setItem('reading_theme', newTheme);
      saveSettings({ reading_theme: newTheme });
    },
    [theme, saveSettings]
  );

  const captureCurrentReadingPosition = useCallback(() => {
    if (pages.length === 0) {
      pendingPositionRestoreRef.current = null;
      return;
    }

    const currentPageIndex = Math.max(0, Math.min(currentPage - 1, pages.length - 1));
    const currentPageContent = pages[currentPageIndex];
    const firstChunk = currentPageContent?.find((item) => item.type === 'chunk');
    const progress = pages.length > 1 ? currentPageIndex / (pages.length - 1) : 0;

    pendingPositionRestoreRef.current = {
      anchorOriginalIndex: firstChunk?.originalIndex ?? null,
      progress,
    };
  }, [currentPage, pages]);

  const handleFontSizeChange = useCallback(
    (newSize: number) => {
      const clampedSize = Math.max(12, Math.min(28, newSize));

      if (clampedSize === fontSize) return;

      // Сохраняем текущее место до изменения размера текста.
      captureCurrentReadingPosition();

      // Выделение фразы привязано к индексам слов, при перепагинации сбрасываем
      clearPhraseSelection();

      setFontSize(clampedSize);

      // Новый размер текста требует повторной пагинации.
      if (structuredContent.length > 0) {
        setIsPaginating(true);
      }

      AsyncStorage.setItem('reading_font_size', String(clampedSize)).catch((error) => {
        console.error('Failed to save font size locally:', error);
      });

      if (settingsDebounceTimeoutRef.current) {
        clearTimeout(settingsDebounceTimeoutRef.current);
      }

      settingsDebounceTimeoutRef.current = setTimeout(() => {
        saveSettings({ reading_font_size: clampedSize });
      }, SETTINGS_SAVE_DEBOUNCE_MS);
    },
    [fontSize, structuredContent.length, captureCurrentReadingPosition, clearPhraseSelection, saveSettings]
  );

  useEffect(() => {
    progressToSaveRef.current = { order: currentOrder, page: currentPage };
    if (isInitialChapterLoad.current) return;
    if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
    debounceTimeoutRef.current = setTimeout(() => {
      saveProgress(currentOrder, currentPage);
    }, PROGRESS_SAVE_DEBOUNCE_MS);
  }, [currentPage, currentOrder, saveProgress]);

  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
      saveProgress(progressToSaveRef.current.order, progressToSaveRef.current.page);
    };
  }, [saveProgress]);

  const findRestoredPageIndex = useCallback(
    (paginatedPages: Page[], snapshot: ReadingPositionSnapshot): number => {
      if (paginatedPages.length === 0) return 0;

      const progressPageIndex = Math.round(snapshot.progress * (paginatedPages.length - 1));

      if (snapshot.anchorOriginalIndex === null) {
        return progressPageIndex;
      }

      const matchingPageIndexes: number[] = [];

      paginatedPages.forEach((page, pageIndex) => {
        const containsAnchor = page.some((item) => item.originalIndex === snapshot.anchorOriginalIndex);

        if (containsAnchor) {
          matchingPageIndexes.push(pageIndex);
        }
      });

      if (matchingPageIndexes.length === 0) {
        return progressPageIndex;
      }

      // Если чанк встречается на нескольких страницах,
      // выбираем страницу, ближайшую к прежнему проценту чтения.
      return matchingPageIndexes.reduce((closestIndex, candidateIndex) => {
        const closestDistance = Math.abs(closestIndex - progressPageIndex);
        const candidateDistance = Math.abs(candidateIndex - progressPageIndex);

        return candidateDistance < closestDistance ? candidateIndex : closestIndex;
      }, matchingPageIndexes[0]);
    },
    []
  );

  const handlePaginated = useCallback(
    (paginatedPages: Page[]) => {
      const totalPages = paginatedPages.length;

      let targetPageIndex = 0;

      if (totalPages > 0) {
        if (isFirstOpenRef.current && isInitialChapterLoad.current) {
          // Первое открытие изначальной главы:
          // используем сохранённую сервером страницу.
          targetPageIndex = Math.max(0, Math.min(initialLastReadPage - 1, totalPages - 1));
        } else if (pendingPositionRestoreRef.current) {
          // Повторная пагинация после изменения шрифта:
          // восстанавливаем место по чанку и проценту.
          targetPageIndex = findRestoredPageIndex(paginatedPages, pendingPositionRestoreRef.current);
        } else {
          // Запасной вариант для непредвиденной перепагинации.
          targetPageIndex = Math.max(0, Math.min(currentPage - 1, totalPages - 1));
        }
      }

      setPages(paginatedPages);
      setIsPaginating(false);

      if (
        totalPages > 0 &&
        chapterData?.chapter?.id &&
        chapterData.chapter.total_pages !== totalPages
      ) {
        apiRequest(
          `/books/${bookId}/chapters/${chapterData.chapter.id}/update_total_pages/`,
          'POST',
          { total_pages: totalPages }
        ).catch((error) => {
          console.error('Failed to update total_pages on backend:', error);
        });
      }

      setTimeout(() => {
        if (!flatListRef.current || totalPages === 0) {
          pendingPositionRestoreRef.current = null;
          return;
        }

        const safePageIndex = Math.max(0, Math.min(targetPageIndex, totalPages - 1));

        flatListRef.current.scrollToIndex({
          index: safePageIndex,
          animated: false,
        });

        setCurrentPage(safePageIndex + 1);

        isInitialChapterLoad.current = false;
        isFirstOpenRef.current = false;
        pendingPositionRestoreRef.current = null;
      }, 50);
    },
    [
      initialLastReadPage,
      initialChapterOrder,
      currentOrder,
      currentPage,
      bookId,
      chapterData,
      findRestoredPageIndex,
    ]
  );

  const getItemLayout = (_: ArrayLike<Page> | null | undefined, index: number) => ({
    length: screenWidth,
    offset: screenWidth * index,
    index,
  });

  const handleSpeak = useCallback(
    (text: string, identifier: string | number, languageCode?: string) => {
      const idStr = String(identifier);
      Speech.stop();

      if (speakingIdentifier === idStr) {
        setSpeakingIdentifier(null);
        return;
      }

      setSpeakingIdentifier(idStr);

      Speech.speak(text, {
        language: languageCode,
        onDone: () => setSpeakingIdentifier(null),
        onStopped: () => setSpeakingIdentifier(null),
        onError: (error) => {
          console.error('Speech synthesis error:', error);
          setSpeakingIdentifier(null);
          showAppAlert({
            title: 'Error',
            message: 'The text could not be reproduced.',
            type: 'error',
          });
        },
      });
    },
    [speakingIdentifier, showAppAlert]
  );

  // Обычный перевод одного слова. Логика выделения фразы живёт в TextChunk.
  const handleWordPress = useCallback(
    async (word: string, chunkIndex: number) => {
      const cleanedWord = word.trim().replace(/[.,!?;:"]+$/, '');
      if (cleanedWord.length === 0) return;

      recordWordClick();

      bottomSheetRef.current?.expand();
      setIsTranslating(true);
      analysisRequestVersionRef.current += 1;
      analysisRequestInFlightRef.current = false;
      setTranslationResult(null);
      setTextAnalysis(null);
      setAnalysisError(null);
      setIsLoadingAnalysis(false);
      const context = getSelectionContext(
        structuredContent,
        chunkIndex
      );

      try {
        const result = (await apiRequest('/translations/', 'POST', {
          text: cleanedWord,
          book: bookId,
          context,
          service: translationService,
        })) as TranslationResult;

        setTranslationResult(result);

        if (!result.error) {
          addKnownWord((result as { original_text?: string }).original_text ?? cleanedWord);
        }
      } catch (e: any) {
        setTranslationResult({
          error: e?.response?.data?.error || 'Failed to complete the translation.',
        });
      } finally {
        setIsTranslating(false);
      }
    },
    [bookId, translationService, recordWordClick, addKnownWord, structuredContent]
  );

  const handlePhraseTranslate = useCallback(async () => {
    if (!phraseSelection || !phraseSelection.end || !phraseSelection.text.trim()) {
      return;
    }

    setIsTranslating(true);
    analysisRequestVersionRef.current += 1;
    analysisRequestInFlightRef.current = false;
    setTranslationResult(null);
    setTextAnalysis(null);
    setAnalysisError(null);
    setIsLoadingAnalysis(false);
    bottomSheetRef.current?.expand();
    const context = getSelectionContext(
      structuredContent,
      phraseSelection.start.chunkIndex
    );

    try {
      const result = (await apiRequest('/translations/', 'POST', {
        text: phraseSelection.text,
        book: bookId,
        context,
        service: translationService,
      })) as TranslationResult;

      setTranslationResult(result);

      if (!result.error) {
        setTranslatedPhraseText(phraseSelection.text);
      }
    } catch (e: any) {
      setTranslationResult({
        error: e?.response?.data?.error || 'Failed to complete the phrase translation.',
      });
    } finally {
      setIsTranslating(false);
    }
  }, [phraseSelection, bookId, translationService, structuredContent]);

  const loadTextAnalysis = useCallback(async () => {
    const translationId = translationResult?.id;

    if (!translationId) {
      setAnalysisError('Translation ID is unavailable.');
      return;
    }

    if (textAnalysis || analysisRequestInFlightRef.current) {
      return;
    }

    const requestVersion = ++analysisRequestVersionRef.current;
    analysisRequestInFlightRef.current = true;

    setIsLoadingAnalysis(true);
    setAnalysisError(null);

    try {
      const result = (await apiRequest(
        `/translations/${translationId}/word-analysis/`,
        'POST',
        {}
      )) as TextAnalysis;

      if (requestVersion !== analysisRequestVersionRef.current) return;

      if (!result || !result.kind || !result.data) {
        throw new Error('Invalid text analysis response.');
      }

      setTextAnalysis(result);
    } catch (e: any) {
      if (requestVersion !== analysisRequestVersionRef.current) return;

      setAnalysisError(
        e?.response?.data?.error ||
          e?.response?.data?.detail ||
          e?.message ||
          'Failed to load text analysis.'
      );
    } finally {
      if (requestVersion === analysisRequestVersionRef.current) {
        analysisRequestInFlightRef.current = false;
        setIsLoadingAnalysis(false);
      }
    }
  }, [translationResult, textAnalysis]);

  const handleChunkTranslate = useCallback(
    async (chunk: StructuredItem) => {
      const chunkIndex = chunk.originalIndex;
      if (chunkTranslations[chunkIndex]?.text) return;

      setChunkTranslations((prev) => ({ ...prev, [chunkIndex]: { isTranslating: true, text: null, error: null } }));

      try {
        const result = (await apiRequest('/translations/', 'POST', {
          text: chunk.content,
          book: bookId,
          service: translationService,
        })) as TranslationResult;
        setChunkTranslations((prev) => ({
          ...prev,
          [chunkIndex]: { isTranslating: false, text: result.translated_text ?? null, error: null },
        }));
      } catch (e: any) {
        setChunkTranslations((prev) => ({
          ...prev,
          [chunkIndex]: { isTranslating: false, text: null, error: e?.response?.data?.error || 'Translation error.' },
        }));
      }
    },
    [bookId, translationService, chunkTranslations]
  );

  const handleSheetChanges = useCallback(
    (index: number) => {
      if (index === -1) {
        clearPhraseSelection();
        setTranslatedPhraseText(null);
      }
    },
    [clearPhraseSelection]
  );

  const handleTouchStart = (event: GestureResponderEvent) => {
    wordTapHandledRef.current = false;
    touchStartTimestamp.current = Date.now();
    touchStartPosition.current = { x: event.nativeEvent.pageX, y: event.nativeEvent.pageY };
  };

  const handleTouchEnd = (event: GestureResponderEvent) => {
    const timeDiff = Date.now() - touchStartTimestamp.current;
    const posDiff = Math.hypot(
      event.nativeEvent.pageX - touchStartPosition.current.x,
      event.nativeEvent.pageY - touchStartPosition.current.y
    );

    if (timeDiff >= TAP_TIME_THRESHOLD || posDiff >= TAP_POS_THRESHOLD) return;

    // Тап пришёлся на слово: шапку и шторку не трогаем
    if (wordTapHandledRef.current) return;

    // Тап по пустому месту при активном выделении: только снимаем выделение
    if (phraseSelection) {
      clearPhraseSelection();
      bottomSheetRef.current?.close();
      return;
    }

    bottomSheetRef.current?.close();
    setControlsVisible((prev) => !prev);
  };

  const changeChapter = useCallback(
    async (newChapterOrder: number) => {
      if (loading) return;

      // Фиксируем место в старой главе
      await saveProgress(currentOrder, currentPage);

      const loaded = await fetchChapter(newChapterOrder);

      // Новая глава открыта: это уже прогресс, даже если ничего не листали
      if (loaded) {
        saveProgress(newChapterOrder, 1);
      }
    },
    [loading, currentOrder, currentPage, fetchChapter, saveProgress]
  );

  // Кнопка «Главы» в шапке: открывает BookDetail, не плодя дубли в стеке.
  const handleOpenBookDetail = useCallback(async () => {
    // Сохраняем прогресс явно, чтобы Detail при GET увидел свежие данные.
    // Пока глава грузится или пагинируется, currentPage ещё недостоверна.
    if (!loading && !isPaginating) {
      await saveProgress(currentOrder, currentPage);
    }

    const routes = navigation.getState().routes;
    const previousRoute = routes[routes.length - 2];

    if (previousRoute?.name === 'BookDetail') {
      // Detail уже прямо под нами: просто возвращаемся,
      // useFocusEffect в Detail обновит данные.
      navigation.goBack();
    } else {
      // Пришли из Library по кнопке ▶: подменяем Reader на Detail.
      navigation.replace('BookDetail', { bookId });
    }
  }, [loading, isPaginating, currentOrder, currentPage, saveProgress, navigation, bookId]);

  const goToNextChapter = () =>
    !loading && chapterData && currentOrder < chapterData.total_chapters && changeChapter(currentOrder + 1);
  const goToPrevChapter = () => !loading && currentOrder > 1 && changeChapter(currentOrder - 1);

  const handleScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { x: number } } }) => {
      const newPageNumber = Math.round(event.nativeEvent.contentOffset.x / screenWidth) + 1;
      if (newPageNumber > 0 && newPageNumber !== currentPage) setCurrentPage(newPageNumber);
    },
    [currentPage]
  );

  const currentTheme = themes[theme];
  const totalChapters = chapterData?.total_chapters || 0;
  const progressPercent = pages.length > 0 ? (currentPage / pages.length) * 100 : 0;

  const pageStyle: PageStyle = useMemo(
    () => ({
      width: screenWidth - 40,
      height: screenHeight - 85 - 120,
      fontSize,
      lineHeight,
    }),
    [fontSize, lineHeight]
  );

  const canTranslatePhrase =
    !!phraseSelection?.end &&
    phraseSelection.text.trim().split(/\s+/).length >= 2 &&
    !isTranslating &&
    phraseSelection.text !== translatedPhraseText;

  const renderPage = useCallback(
    ({ item }: ListRenderItemInfo<Page>) => (
      <View style={{ width: screenWidth }}>
        <BookPage
          pageContent={item}
          onWordPress={handleWordPress}
          theme={currentTheme}
          fontSize={fontSize}
          lineHeight={lineHeight}
          onChunkTranslate={handleChunkTranslate}
          chunkTranslations={chunkTranslations}
          onSpeak={handleSpeak}
          speakingIdentifier={speakingIdentifier}
          bookLanguage={chapterData?.chapter?.book_language || 'en-US'}
          knownWords={knownWords}
        />
      </View>
    ),
    [handleWordPress, currentTheme, fontSize, lineHeight, handleChunkTranslate, chunkTranslations, handleSpeak, speakingIdentifier, chapterData, knownWords]
  );

  // Стабильный extraData, чтобы FlatList не перерисовывал страницы без причины
  const listExtraData = useMemo(
    () => ({ theme, fontSize, pages: pages.length, chunkTranslations, speakingIdentifier, knownWords }),
    [theme, fontSize, pages.length, chunkTranslations, speakingIdentifier, knownWords]
  );

  return (
    <GestureHandlerRootView style={styles.container}>
      <LinearGradient colors={currentTheme.bg} style={styles.container}>
        <StatusBar barStyle={theme === 'dark' ? 'light-content' : 'dark-content'} />

        {isPaginating && <Paginator structuredContent={structuredContent} pageStyle={pageStyle} onPaginated={handlePaginated} />}

        <View style={styles.contentArea} onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
          {loading ? (
            <ActivityIndicator size="large" color={currentTheme.tint} />
          ) : isPaginating ? (
            <View style={styles.statusContainer}>
              <ActivityIndicator size="large" color={currentTheme.tint} />
              <Text style={[styles.statusText, { color: currentTheme.tint }]}>Formatting page...</Text>
            </View>
          ) : (
            <FlatList<Page>
              ref={flatListRef}
              data={pages}
              renderItem={renderPage}
              keyExtractor={(_, index) => `page-${index}`}
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={handleScroll}
              getItemLayout={getItemLayout}
              removeClippedSubviews={true}
              windowSize={5}
              initialNumToRender={1}
              maxToRenderPerBatch={3}
              extraData={listExtraData}
            />
          )}
        </View>

        {canTranslatePhrase ? (
          <TouchableOpacity
            onPress={handlePhraseTranslate}
            accessibilityLabel="Translate selected phrase"
            style={[styles.phraseTranslateButton, { backgroundColor: currentTheme.ui_bg }]}
          >
            <Ionicons name="language-outline" size={24} color={currentTheme.tint} />
          </TouchableOpacity>
        ) : null}

        <Animated.View
          style={[styles.header, { backgroundColor: currentTheme.ui_bg, opacity: controlsOpacity, pointerEvents: controlsVisible ? 'auto' : 'none' }]}
        >
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconButton}>
            <Ionicons name="arrow-back" size={24} color={currentTheme.tint} />
          </TouchableOpacity>
          <View style={styles.headerInfo}>
            <Text style={[styles.headerTitle, { color: currentTheme.tint }]} numberOfLines={1}>
              {chapterData?.chapter.title || 'Loading...'}
            </Text>
            <Text style={[styles.progressText, { color: currentTheme.tint }]}>
              Chapter {currentOrder} of {totalChapters || '...'}
            </Text>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.iconButton}
              onPress={handleOpenBookDetail}
              accessibilityLabel="Chapters"
            >
              <Ionicons name="list-outline" size={24} color={currentTheme.tint} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton} onPress={() => setStatsModalVisible(true)}>
              <Ionicons name="ellipsis-vertical" size={22} color={currentTheme.tint} />
            </TouchableOpacity>
          </View>
        </Animated.View>

        <Animated.View
          style={[styles.footer, { backgroundColor: currentTheme.ui_bg, opacity: controlsOpacity, pointerEvents: controlsVisible ? 'auto' : 'none' }]}
        >
          <View style={styles.footerContent}>
            <View style={styles.progressFooterContainer}>
              <Text style={[styles.progressFooterText, { color: currentTheme.tint }]}>
                Page {currentPage} of {pages.length}
              </Text>
              <View style={styles.progressFooterBar}>
                <View style={[styles.progressFooterFill, { width: `${progressPercent}%`, backgroundColor: currentTheme.tint }]} />
              </View>
            </View>
            <View style={styles.serviceSelectorContainer}>
              <TouchableOpacity
                style={[styles.serviceButton, translationService === 'deepl' && styles.serviceButtonActive]}
                onPress={() => setTranslationService('deepl')}
              >
                <Text style={[styles.serviceButtonText, { color: currentTheme.tint }]}>DeepL</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.serviceButton, translationService === 'microsoft' && styles.serviceButtonActive]}
                onPress={() => setTranslationService('microsoft')}
              >
                <Text style={[styles.serviceButtonText, { color: currentTheme.tint }]}>Microsoft</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.serviceButton, translationService === 'deepseek' && styles.serviceButtonActive]}
                onPress={() => setTranslationService('deepseek')}
              >
                <Text style={[styles.serviceButtonText, { color: currentTheme.tint }]}>DeepSeek</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.settings}>
              <TouchableOpacity onPress={() => handleFontSizeChange(fontSize - 1)} style={styles.iconButton}>
                <Text style={[styles.fontSetting, { color: currentTheme.tint }]}>A-</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleThemeChange('light')} style={[styles.themeButton, theme === 'light' && styles.themeButtonActive]}>
                <View style={[styles.themeCircle, { backgroundColor: '#f5f5f5' }]} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleThemeChange('sepia')} style={[styles.themeButton, theme === 'sepia' && styles.themeButtonActive]}>
                <View style={[styles.themeCircle, { backgroundColor: '#f4ecd8' }]} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleThemeChange('dark')} style={[styles.themeButton, theme === 'dark' && styles.themeButtonActive]}>
                <View style={[styles.themeCircle, { backgroundColor: '#2c3e50' }]} />
              </TouchableOpacity>
              <TouchableOpacity onPress={() => handleFontSizeChange(fontSize + 1)} style={styles.iconButton}>
                <Text style={[styles.fontSetting, { color: currentTheme.tint }]}>A+</Text>
              </TouchableOpacity>
            </View>
          </View>
          <TouchableOpacity onPress={goToPrevChapter} disabled={loading || currentOrder <= 1} style={styles.navButtonLeft}>
            <Ionicons name="chevron-back" size={24} color={currentOrder > 1 ? currentTheme.tint : currentTheme.disabled} />
            <Text style={[styles.navText, { color: currentOrder > 1 ? currentTheme.tint : currentTheme.disabled }]}>Prev</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={goToNextChapter} disabled={loading || !chapterData || currentOrder >= totalChapters} style={styles.navButtonRight}>
            <Text style={[styles.navText, { color: !chapterData || currentOrder < totalChapters ? currentTheme.tint : currentTheme.disabled }]}>Next</Text>
            <Ionicons name="chevron-forward" size={24} color={!chapterData || currentOrder < totalChapters ? currentTheme.tint : currentTheme.disabled} />
          </TouchableOpacity>
        </Animated.View>
      </LinearGradient>

      {/* --- ИНТЕРАКТИВНЫЕ КОМПОНЕНТЫ ЗА ПРЕДЕЛАМИ ГРАДИЕНТА --- */}
      <TranslationBottomSheet
        bottomSheetRef={bottomSheetRef}
        isTranslating={isTranslating}
        translationResult={translationResult}
        textAnalysis={textAnalysis}
        isLoadingAnalysis={isLoadingAnalysis}
        analysisError={analysisError}
        onLoadAnalysis={loadTextAnalysis}
        theme={currentTheme}
        onChange={handleSheetChanges}
        onSpeak={handleSpeak}
        bookLanguage={chapterData?.chapter?.book_language || 'en-US'}
      />
      <ReadingStatsModal
        visible={statsModalVisible}
        onClose={() => setStatsModalVisible(false)}
        stats={readingStats}
      />
      {appAlert}
    </GestureHandlerRootView>
  );
};

// --- СТИЛИ ---
const styles = StyleSheet.create({
  container: { flex: 1 },
  contentArea: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  statusContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  statusText: { marginTop: 15, fontSize: 16 },
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 85,
    paddingTop: 35,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    zIndex: 10,
    borderBottomLeftRadius: 15,
    borderBottomRightRadius: 15,
  },
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 120,
    paddingBottom: 25,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 10,
    borderTopLeftRadius: 15,
    borderTopRightRadius: 15,
  },
  headerInfo: { alignItems: 'center', flex: 1, marginHorizontal: 10 },
  headerTitle: { fontSize: 16, fontWeight: 'bold' },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  progressText: { fontSize: 12 },
  iconButton: { padding: 10 },
  footerContent: { flex: 1, justifyContent: 'space-between', paddingBottom: 5, paddingTop: 5 },
  progressFooterContainer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 },
  progressFooterText: { fontSize: 12, minWidth: 80, textAlign: 'center' },
  progressFooterBar: { flex: 1, height: 3, backgroundColor: 'rgba(0,0,0,0.1)', borderRadius: 1.5 },
  progressFooterFill: { height: '100%', borderRadius: 1.5 },
  serviceSelectorContainer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, height: 25 },
  serviceButton: { paddingVertical: 4, paddingHorizontal: 12, borderRadius: 15, borderWidth: 1.5, borderColor: 'transparent' },
  serviceButtonActive: { borderColor: '#3498db', backgroundColor: 'rgba(52, 152, 219, 0.1)' },
  serviceButtonText: { fontSize: 12, fontWeight: '500' },
  settings: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  fontSetting: { fontSize: 18, fontWeight: 'bold' },
  themeButton: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  themeButtonActive: { borderColor: '#3498db' },
  themeCircle: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, borderColor: 'rgba(0,0,0,0.1)' },
  navButtonLeft: { position: 'absolute', left: 10, bottom: 45, flexDirection: 'row', alignItems: 'center' },
  navButtonRight: { position: 'absolute', right: 10, bottom: 45, flexDirection: 'row', alignItems: 'center' },
  navText: { fontSize: 16 },
  phraseTranslateButton: {
    position: 'absolute',
    right: 20,
    bottom: 135,
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    elevation: 6,
    shadowOpacity: 0.15,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
  },
});

export default BookReaderScreen;