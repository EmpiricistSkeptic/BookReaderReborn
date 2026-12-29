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

import { useFocusEffect } from '@react-navigation/native';
import { apiRequest } from '../services/apiService';
import { useFlashLingoTransfer } from '../hooks/useFlashLingoTransfer';
import TranslationBottomSheet, { TranslationResult, TextAnalysis, ChunkTranslationState, ThemeConfig } from '../components/TranslationBottomSheet';
import { processTextToStructuredChunks } from '../utils/textProcessor';
import { normalizeWord } from '../utils/normalizeWord';
import BookPage from '../components/BookPage';
import Paginator, { StructuredItem, PageStyle } from '../components/Paginator';
import ReadingStatsModal from '../components/ReadingStatsModal';
import { useReadingStats } from '../hooks/useReadingStats';
import {
  generateUuidV4,
  getDeviceId,
  getDeviceTimezone,
  submitPositionChange,
  PositionChangeRequest,
  ReadingNavigationType,
} from '../services/readingActivityService';
import { ManualPositionChangeQueue } from '../utils/manualPositionQueue';
import { ManualPositionLeaveGuard } from '../utils/manualPositionLeaveGuard';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

import { useAuth } from '../contexts/AuthContext';

import { useSelection } from '../contexts/SelectionContext';
import { useAppAlert } from '../components/AppAlert';

import { ReaderHeader, ReaderFooter } from '../components/ReaderChrome';

// --- Константы ---
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
const TAP_TIME_THRESHOLD = 250;
const TAP_POS_THRESHOLD = 10;
const PROGRESS_SAVE_DEBOUNCE_MS = 1500;
const PROGRESS_TIMING_LOG_THRESHOLD_MS = 1000;
const SETTINGS_SAVE_DEBOUNCE_MS = 1000;

// expo-speech на Android стабильно работает с кодом без региона ("en", "es"),
// а "en-US" в некоторых случаях молча откатывается на голос по умолчанию.
const DEFAULT_SPEECH_LANGUAGE = 'en';

const UNKNOWN_LANGUAGE_CODES = new Set(['und', 'mul', 'zxx', 'mis', 'unknown', '']);

const normalizeBookLanguage = (raw?: string | null): string => {
  const value = (raw ?? '').trim().replace('_', '-').toLowerCase();
  if (UNKNOWN_LANGUAGE_CODES.has(value)) {
    return DEFAULT_SPEECH_LANGUAGE;
  }
  return value.split('-')[0];
};

export type ThemeName = 'light' | 'sepia' | 'dark' | 'black';

const themes: Record<ThemeName, ThemeConfig> = {
  light: { type: 'color', bg: ['#f5f5f5', '#e8e8e8'], text: '#2c3e50', tint: '#34495e', disabled: '#b0b9c1', ui_bg: 'rgba(255, 255, 255, 0.95)' },
  sepia: { type: 'color', bg: ['#f4ecd8', '#e9dec7'], text: '#5b4636', tint: '#7b6656', disabled: '#ab9a8e', ui_bg: 'rgba(244, 236, 216, 0.95)' },
  dark: { type: 'color', bg: ['#2c3e50', '#212f3c'], text: '#ecf0f1', tint: '#bdc3c7', disabled: '#7f8c8d', ui_bg: 'rgba(44, 62, 80, 0.95)' },
  black: { type: 'color', bg: ['#000000', '#0a0a0a'], text: '#e6e6e6', tint: '#cfcfcf', disabled: '#6b6b6b', ui_bg: 'rgba(16, 16, 16, 0.96)' },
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
  const {
    transferredIds,
    transferringIds,
    syncTransferredStatus,
    transferEntry,
  } = useFlashLingoTransfer({ showAppAlert });
  const { bookId, initialChapterOrder, initialLastReadPage = 1 } = route.params;
  const { phraseSelection, clearPhraseSelection, wordTapHandledRef } = useSelection();
  const { stats: readingStats, recordWordClick } = useReadingStats(bookId);
  const [statsModalVisible, setStatsModalVisible] = useState<boolean>(false);
  const [manualSaveError, setManualSaveError] = useState<string | null>(null);
  const [unsavedManualCount, setUnsavedManualCount] = useState<number>(0);

  // --- Состояния ---
  const [chapterData, setChapterData] = useState<ChapterResponse | null>(null);
  const [structuredContent, setStructuredContent] = useState<StructuredItem[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [currentOrder, setCurrentOrder] = useState<number>(initialChapterOrder);
  const [loading, setLoading] = useState<boolean>(true);
  const [isPaginating, setIsPaginating] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [displayPage, setDisplayPage] = useState<number>(1);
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
  // Synchronous mirror of currentPage state, used to deduplicate rapid scroll callbacks.
  const currentPageRef = useRef<number>(1);
  const controlsOpacity = useRef(new Animated.Value(1)).current;
  const bottomSheetRef = useRef<BottomSheet>(null);
  const touchStartTimestamp = useRef<number>(0);
  const touchStartPosition = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const isInitialChapterLoad = useRef<boolean>(true);
  const pendingPositionRestoreRef = useRef<ReadingPositionSnapshot | null>(null);
  const debounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressToSaveRef = useRef<{ order: number; page: number }>({ order: currentOrder, page: currentPage });
  const totalPagesSyncRef = useRef<{ order: number; promise: Promise<boolean> } | null>(null);
  const chapterLoadVersionRef = useRef<number>(0);
  const settingsDebounceTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isFirstOpenRef = useRef<boolean>(true);
  const analysisRequestVersionRef = useRef<number>(0);
  const analysisRequestInFlightRef = useRef<boolean>(false);
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const manualPageTargetRef = useRef<{ order: number; page: number } | null>(null);
  const pendingChapterNavigationRef = useRef<{
    previousOrder: number;
    previousPage: number;
  } | null>(null);
  const lastPositionWasManualRef = useRef<boolean>(false);
  const manualQueueRef = useRef<
    ManualPositionChangeQueue<PositionChangeRequest> | null
  >(null);
  const manualEventEnqueuedAtRef = useRef<Map<string, number>>(new Map());
  const manualQueueBusySinceRef = useRef<number | null>(null);
  const readerMountedRef = useRef<boolean>(true);
  const deviceIdRef = useRef<string | null>(null);
  const flashLingoStatusSyncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFlashLingoStatusIdRef = useRef<number | null>(null);
  const isFlashLingoSheetVisibleRef = useRef<boolean>(false);

  useEffect(() => {
    readerMountedRef.current = true;
    return () => {
      readerMountedRef.current = false;
      if (flashLingoStatusSyncTimerRef.current !== null) {
        clearTimeout(flashLingoStatusSyncTimerRef.current);
        flashLingoStatusSyncTimerRef.current = null;
      }
      pendingFlashLingoStatusIdRef.current = null;
    };
  }, []);

  const currentFlashLingoTranslationId = useMemo(() => {
    const id = translationResult?.id;
    return typeof id === 'number' && Number.isInteger(id) && id > 0
      ? id
      : null;
  }, [translationResult?.id]);

  const refreshFlashLingoStatusFor = useCallback(
    (translationId: number | null) => {
      if (translationId === null) return;

      pendingFlashLingoStatusIdRef.current = translationId;
      if (flashLingoStatusSyncTimerRef.current !== null) return;

      // Coalesce near-simultaneous triggers (result load, sheet open, focus)
      // into one status request while keeping the backend as source of truth.
      flashLingoStatusSyncTimerRef.current = setTimeout(() => {
        flashLingoStatusSyncTimerRef.current = null;
        const pendingId = pendingFlashLingoStatusIdRef.current;
        pendingFlashLingoStatusIdRef.current = null;
        if (pendingId !== null) {
          void syncTransferredStatus([pendingId]);
        }
      }, 50);
    },
    [syncTransferredStatus]
  );

  useEffect(() => {
    if (currentFlashLingoTranslationId === null) return;
    refreshFlashLingoStatusFor(currentFlashLingoTranslationId);
  }, [currentFlashLingoTranslationId, refreshFlashLingoStatusFor]);

  useFocusEffect(
    useCallback(() => {
      if (currentFlashLingoTranslationId !== null) {
        refreshFlashLingoStatusFor(currentFlashLingoTranslationId);
      }
    }, [currentFlashLingoTranslationId, refreshFlashLingoStatusFor])
  );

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

    getDeviceId()
      .then((deviceId) => {
        deviceIdRef.current = deviceId;
      })
      .catch((error) => {
        console.warn('[ReadingStreak] Failed to initialize device id:', error);
      });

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
      chapterLoadVersionRef.current += 1;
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

        console.log('[TTS] book_language from API:', JSON.stringify(data.chapter.book_language));

        setStructuredContent(processedContent);
        setChapterData(data);
        setCurrentOrder(order);
        currentPageRef.current = 1;
        setCurrentPage(1);
        setDisplayPage(1);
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

      const pendingTotalPagesSync = totalPagesSyncRef.current;
      if (pendingTotalPagesSync?.order === order) {
        const totalPagesSaved = await pendingTotalPagesSync.promise;
        if (!totalPagesSaved) return;
      }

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

  const getManualQueue = useCallback((): ManualPositionChangeQueue<PositionChangeRequest> => {
    if (!manualQueueRef.current) {
      manualQueueRef.current = new ManualPositionChangeQueue<PositionChangeRequest>(
        async (payload) => {
          const enqueuedAt = manualEventEnqueuedAtRef.current.get(payload.event_id);
          manualEventEnqueuedAtRef.current.delete(payload.event_id);
          const queueWaitMs =
            enqueuedAt !== undefined ? Date.now() - enqueuedAt : null;
          const requestStartedAt = Date.now();
          const deviceId = deviceIdRef.current ?? (await getDeviceId());
          deviceIdRef.current = deviceId;
          let failed = false;
          try {
            await submitPositionChange(bookId, {
              ...payload,
              device_id: payload.device_id ?? deviceId,
            });
          } catch (error) {
            failed = true;
            throw error;
          } finally {
            const requestMs = Date.now() - requestStartedAt;
            if (
              queueWaitMs !== null &&
              (queueWaitMs >= PROGRESS_TIMING_LOG_THRESHOLD_MS ||
                requestMs >= PROGRESS_TIMING_LOG_THRESHOLD_MS ||
                failed)
            ) {
              console.warn(
                `[ReadingProgress] position change timing: queue_wait_ms=${queueWaitMs} request_ms=${requestMs} failed=${failed}`
              );
            }
          }
        },
        {
          onPendingCount: (count) => {
            if (readerMountedRef.current) {
              setUnsavedManualCount(count);
            }
          },
          onFailure: (count) => {
            if (readerMountedRef.current) {
              setManualSaveError(
                'Reading progress is not saved. Check your connection and retry.'
              );
              setUnsavedManualCount(count);
            }
          },
          onSuccess: () => {
            const busySince = manualQueueBusySinceRef.current;
            manualQueueBusySinceRef.current = null;
            if (busySince !== null) {
              const totalMs = Date.now() - busySince;
              if (totalMs >= PROGRESS_TIMING_LOG_THRESHOLD_MS) {
                console.warn(
                  `[ReadingProgress] position queue idle timing: total_ms=${totalMs}`
                );
              }
            }
            if (readerMountedRef.current) {
              setManualSaveError(null);
              setUnsavedManualCount(0);
            }
          },
        }
      );
    }

    return manualQueueRef.current;
  }, [bookId]);

  const retryManualSave = useCallback(() => {
    const queue = manualQueueRef.current;
    if (!queue || queue.pendingCount === 0) {
      return;
    }

    if (readerMountedRef.current) {
      setManualSaveError(null);
    }
    void queue.retry();
  }, []);

  const enqueueManualPositionChange = useCallback(
    (
      previousOrder: number,
      previousPage: number,
      targetOrder: number,
      targetPage: number
    ): Promise<void> => {
      if (
        previousOrder === targetOrder &&
        previousPage === targetPage
      ) {
        return Promise.resolve();
      }

      if (!previousPage || previousPage <= 0 || targetPage <= 0) {
        return Promise.resolve();
      }

      let navigationType: ReadingNavigationType;
      if (targetOrder !== previousOrder) {
        navigationType = 'chapter_change';
      } else if (targetPage > previousPage) {
        navigationType = 'page_forward';
      } else if (targetPage < previousPage) {
        navigationType = 'page_backward';
      } else {
        navigationType = 'other_navigation';
      }

      const payload: PositionChangeRequest = {
        event_id: generateUuidV4(),
        chapter_order: targetOrder,
        last_read_page: targetPage,
        navigation_type: navigationType,
        timezone: getDeviceTimezone(),
        previous_chapter_order: previousOrder,
        previous_last_read_page: previousPage,
      };

      const queue = getManualQueue();
      const enqueuedAt = Date.now();
      manualEventEnqueuedAtRef.current.set(payload.event_id, enqueuedAt);
      if (queue.pendingCount === 0 && manualQueueBusySinceRef.current === null) {
        manualQueueBusySinceRef.current = enqueuedAt;
      }
      return queue.enqueue(payload);
    },
    [getManualQueue]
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
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = null;
    }

    const manualTarget = manualPageTargetRef.current;
    if (
      manualTarget &&
      manualTarget.order === currentOrder &&
      manualTarget.page === currentPage
    ) {
      manualPageTargetRef.current = null;
      return;
    }

    debounceTimeoutRef.current = setTimeout(() => {
      saveProgress(currentOrder, currentPage);
    }, PROGRESS_SAVE_DEBOUNCE_MS);
  }, [currentPage, currentOrder, saveProgress]);

  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) clearTimeout(debounceTimeoutRef.current);
      if (
        !isInitialChapterLoad.current &&
        !lastPositionWasManualRef.current
      ) {
        saveProgress(progressToSaveRef.current.order, progressToSaveRef.current.page);
      }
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
      const wasInitialChapterLoad = isInitialChapterLoad.current;
      const chapterLoadVersion = chapterLoadVersionRef.current;
      const chapterId = chapterData?.chapter?.id;
      const pendingChapterNavigation = pendingChapterNavigationRef.current;

      let targetPageIndex = 0;

      if (totalPages > 0) {
        if (isFirstOpenRef.current && isInitialChapterLoad.current) {
          // Первое открытие изначальной главы:
          // используем сохранённую сервером страницу.
          targetPageIndex = Math.max(0, Math.min(initialLastReadPage - 1, totalPages - 1));
        } else if (pendingChapterNavigation) {
          // Ручной переход на другую главу всегда начинается с первой страницы.
          targetPageIndex = 0;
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

      const totalPagesSync =
        totalPages > 0 && chapterId
          ? chapterData?.chapter?.total_pages === totalPages
            ? Promise.resolve(true)
            : Promise.resolve()
                .then(() =>
                  apiRequest(
                    `/books/${bookId}/chapters/${chapterId}/update_total_pages/`,
                    'POST',
                    { total_pages: totalPages }
                  )
                )
                .then(() => true)
                .catch((error) => {
                  console.error(
                    'Failed to update total_pages on backend:',
                    error
                  );
                  return false;
                })
          : Promise.resolve(false);

      totalPagesSyncRef.current = {
        order: currentOrder,
        promise: totalPagesSync,
      };

      setTimeout(() => {
        if (totalPages === 0) {
          pendingPositionRestoreRef.current = null;
          return;
        }

        const safePageIndex = Math.max(0, Math.min(targetPageIndex, totalPages - 1));

        isProgrammaticScrollRef.current = true;
        if (flatListRef.current) {
          flatListRef.current.scrollToIndex({
            index: safePageIndex,
            animated: false,
          });
        }
        setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 350);

        const pageToSave = safePageIndex + 1;
        progressToSaveRef.current = {
          order: currentOrder,
          page: pageToSave,
        };

        if (pendingChapterNavigation) {
          manualPageTargetRef.current = {
            order: currentOrder,
            page: pageToSave,
          };
          lastPositionWasManualRef.current = true;
        }

        currentPageRef.current = pageToSave;
        setCurrentPage(pageToSave);
        setDisplayPage(pageToSave);

        isFirstOpenRef.current = false;
        pendingPositionRestoreRef.current = null;

        if (wasInitialChapterLoad) {
          void totalPagesSync.then(async (totalPagesSaved) => {
            if (chapterLoadVersion !== chapterLoadVersionRef.current) return;
            if (progressToSaveRef.current.order !== currentOrder) return;

            isInitialChapterLoad.current = false;

            const latestProgress = progressToSaveRef.current;
            if (latestProgress.order !== currentOrder) return;

            const chapterNavigation = pendingChapterNavigationRef.current;
            if (chapterNavigation) {
              pendingChapterNavigationRef.current = null;
              enqueueManualPositionChange(
                chapterNavigation.previousOrder,
                chapterNavigation.previousPage,
                latestProgress.order,
                latestProgress.page
              );
              return;
            }

            if (!totalPagesSaved) return;
            await saveProgress(latestProgress.order, latestProgress.page);
          });
        }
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
      saveProgress,
      enqueueManualPositionChange,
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

      // Защита от мусорных значений вроде "und" из метаданных EPUB
      const language = normalizeBookLanguage(languageCode);

      // --- ВРЕМЕННАЯ ОТЛАДКА (потом удалить) ---
      console.log('[TTS] raw languageCode:', JSON.stringify(languageCode));
      console.log('[TTS] normalized language:', language);
      console.log('[TTS] text:', text.slice(0, 40));
      (async () => {
        try {
          const voices = await Speech.getAvailableVoicesAsync();
          const prefix = language.slice(0, 2).toLowerCase();
          const matching = voices.filter((v) =>
            v.language.toLowerCase().startsWith(prefix)
          );
          console.log(
            `[TTS] voices matching "${prefix}":`,
            matching.length,
            matching.slice(0, 5).map((v) => `${v.identifier} (${v.language})`)
          );
        } catch (e) {
          console.log('[TTS] getAvailableVoicesAsync failed:', e);
        }
      })();
      // --- КОНЕЦ ОТЛАДКИ ---

      Speech.speak(text, {
        language,
        onStart: () => console.log('[TTS] started, language =', language),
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

  const handleAddToFlashLingo = useCallback(() => {
    const translationId = translationResult?.id;
    if (
      typeof translationId !== 'number' ||
      !Number.isInteger(translationId) ||
      translationId <= 0
    ) {
      showAppAlert({
        title: 'Cannot add to FlashLingo',
        message: 'Translation information is unavailable. Please try again.',
        type: 'error',
      });
      return;
    }

    transferEntry({
      id: translationId,
      original_text: translationResult?.original_text ?? '',
    });
  }, [translationResult, transferEntry, showAppAlert]);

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
        isFlashLingoSheetVisibleRef.current = false;
        clearPhraseSelection();
        setTranslatedPhraseText(null);
        return;
      }

      if (!isFlashLingoSheetVisibleRef.current) {
        isFlashLingoSheetVisibleRef.current = true;
        if (currentFlashLingoTranslationId !== null) {
          refreshFlashLingoStatusFor(currentFlashLingoTranslationId);
        }
      }
    },
    [
      clearPhraseSelection,
      currentFlashLingoTranslationId,
      refreshFlashLingoStatusFor,
    ]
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
      if (loading || isPaginating || isInitialChapterLoad.current) return;

      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
      }

      // Capture the device-local reading position immediately before the
      // user-initiated chapter navigation.
      pendingChapterNavigationRef.current = {
        previousOrder: currentOrder,
        previousPage: currentPageRef.current,
      };

      const loaded = await fetchChapter(newChapterOrder);
      if (!loaded) {
        pendingChapterNavigationRef.current = null;
      }
    },
    [loading, isPaginating, currentOrder, fetchChapter]
  );

  // Кнопка «Главы» в шапке: открывает BookDetail, не плодя дубли в стеке.
  const handleOpenBookDetail = useCallback(async () => {
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
      debounceTimeoutRef.current = null;
    }

    // Let queued manual position changes reach the server before navigating.
    const manualQueue = manualQueueRef.current;
    if (manualQueue && !manualQueue.hasFailed) {
      await manualQueue.waitForIdle();
    }

    // Only use the legacy automatic save when the current position was not
    // already persisted by a genuine position_changes event.
    if (
      !loading &&
      !isPaginating &&
      !lastPositionWasManualRef.current
    ) {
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

  useEffect(() => {
    const leaveGuard = new ManualPositionLeaveGuard<unknown>({
      getQueue: () => manualQueueRef.current,
      isActive: () => readerMountedRef.current,
      dispatchAction: (action) => {
        if (action) {
          navigation.dispatch(action as any);
        } else {
          navigation.goBack();
        }
      },
      showSavingWarning: (_pendingCount, handlers) => {
        showAppAlert({
          title: 'Saving reading position',
          message: 'Your latest reading position is still being confirmed by the server.',
          type: 'warning',
          buttons: [
            { text: 'Stay', style: 'cancel' as const },
            {
              text: 'Leave anyway',
              style: 'destructive' as const,
              onPress: handlers.leaveAnyway,
            },
          ],
        });
      },
      showFailedWarning: (pendingCount, handlers) => {
        showAppAlert({
          title: 'Reading progress not saved',
          message: `${pendingCount} reading position update${pendingCount === 1 ? '' : 's'} not confirmed by the server. Retry before leaving, or leave without saving.`,
          type: 'warning',
          buttons: [
            { text: 'Stay', style: 'cancel' as const },
            { text: 'Retry', onPress: handlers.retry },
            {
              text: 'Leave anyway',
              style: 'destructive' as const,
              onPress: handlers.leaveAnyway,
            },
          ],
        });
      },
      onLeaveAnyway: () => {
        manualQueueRef.current?.clear();
        manualEventEnqueuedAtRef.current.clear();
        manualQueueBusySinceRef.current = null;
        if (readerMountedRef.current) {
          setManualSaveError(null);
          setUnsavedManualCount(0);
        }
      },
      onRetry: retryManualSave,
    });

    const unsubscribe = (navigation as any).addListener(
      'beforeRemove',
      (event: any) => {
        leaveGuard.handleBeforeRemove(event);
      }
    );
    return () => {
      leaveGuard.dispose();
      unsubscribe();
    };
  }, [navigation, retryManualSave, showAppAlert]);

  const goToNextChapter = () =>
    !loading && !isPaginating && chapterData && currentOrder < chapterData.total_chapters && changeChapter(currentOrder + 1);
  const goToPrevChapter = () => !loading && !isPaginating && currentOrder > 1 && changeChapter(currentOrder - 1);

  const handleScroll = useCallback(
    (event: { nativeEvent: { contentOffset: { x: number } } }) => {
      if (isProgrammaticScrollRef.current) return;
      if (loading || isPaginating || isInitialChapterLoad.current) return;

      const newPageNumber = Math.round(event.nativeEvent.contentOffset.x / screenWidth) + 1;
      const previousPage = currentPageRef.current;

      // The ref is updated synchronously below, so a duplicate callback for
      // this same destination is ignored even before React re-renders.
      if (newPageNumber <= 0 || newPageNumber === previousPage) return;

      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
        debounceTimeoutRef.current = null;
      }

      const previousOrder = currentOrder;

      currentPageRef.current = newPageNumber;
      manualPageTargetRef.current = {
        order: previousOrder,
        page: newPageNumber,
      };
      lastPositionWasManualRef.current = true;

      setCurrentPage(newPageNumber);
      void enqueueManualPositionChange(
        previousOrder,
        previousPage,
        previousOrder,
        newPageNumber
      );
    },
    [
      currentOrder,
      loading,
      isPaginating,
      enqueueManualPositionChange,
    ]
  );

  // Синхронизируем визуальный номер с фактической страницей.
useEffect(() => {
  setDisplayPage(currentPage);
}, [currentPage]);

// Обновляем номер страницы непосредственно во время свайпа.
// Не затрагиваем сохранение прогресса и очередь событий.
const handlePageIndicatorScroll = useCallback(
  (event: { nativeEvent: { contentOffset: { x: number } } }) => {
    if (isProgrammaticScrollRef.current) return;
    if (loading || isPaginating || isInitialChapterLoad.current) return;

    const page =
      Math.round(event.nativeEvent.contentOffset.x / screenWidth) + 1;

    if (page >= 1 && page <= pages.length) {
      setDisplayPage(page);
    }
  },
  [loading, isPaginating, pages.length]
);

  const bookLanguage = useMemo(
    () => normalizeBookLanguage(chapterData?.chapter?.book_language),
    [chapterData?.chapter?.book_language]
  );

  const currentTheme = themes[theme];
  const totalChapters = chapterData?.total_chapters || 0;
  const progressPercent = pages.length > 0
    ? (displayPage / pages.length) * 100
    : 0;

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
          bookLanguage={bookLanguage}
          knownWords={knownWords}
        />
      </View>
    ),
    [handleWordPress, currentTheme, fontSize, lineHeight, handleChunkTranslate, chunkTranslations, handleSpeak, speakingIdentifier, bookLanguage, knownWords]
  );

  // Стабильный extraData, чтобы FlatList не перерисовывал страницы без причины
  const listExtraData = useMemo(
    () => ({ theme, fontSize, pages: pages.length, chunkTranslations, speakingIdentifier, knownWords }),
    [theme, fontSize, pages.length, chunkTranslations, speakingIdentifier, knownWords]
  );

  return (
    <GestureHandlerRootView style={styles.container}>
      <LinearGradient colors={currentTheme.bg} style={styles.container}>
        <StatusBar barStyle={theme === 'dark' || theme === 'black' ? 'light-content' : 'dark-content'} />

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
              onScroll={handlePageIndicatorScroll}
              scrollEventThrottle={16}
              onMomentumScrollEnd={handleScroll}
              onScrollBeginDrag={() => {
                isProgrammaticScrollRef.current = false;
              }}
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
            style={[
              styles.phraseTranslateButton,
              {
                backgroundColor: theme === 'black' ? '#4338CA' : currentTheme.ui_bg,
              },
            ]}
          >
            <Ionicons
              name="language-outline"
              size={24}
              color={theme === 'black' ? '#FFFFFF' : currentTheme.tint}
            />
          </TouchableOpacity>
        ) : null}

        <ReaderHeader
          theme={currentTheme}
          opacity={controlsOpacity}
          visible={controlsVisible}
          title={chapterData?.chapter.title}
          chapterOrder={currentOrder}
          totalChapters={totalChapters}
          onBack={() => navigation.goBack()}
          onOpenChapters={handleOpenBookDetail}
          onOpenStats={() => setStatsModalVisible(true)}
        />

        {manualSaveError ? (
          <View style={styles.syncErrorBanner}>
            <Ionicons name="cloud-offline-outline" size={20} color="#F0C77A" />
            <View style={styles.syncErrorContent}>
              <Text style={styles.syncErrorTitle}>Reading progress not saved</Text>
              <Text style={styles.syncErrorSubtitle} numberOfLines={2}>
                {unsavedManualCount > 1
                  ? `${unsavedManualCount} position updates pending. Tap Retry.`
                  : 'Tap Retry to confirm this reading position.'}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.syncRetryButton}
              onPress={retryManualSave}
              activeOpacity={0.85}
              accessibilityLabel="Retry saving reading progress"
            >
              <Text style={styles.syncRetryText}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <ReaderFooter
          theme={currentTheme}
          themeName={theme}
          opacity={controlsOpacity}
          visible={controlsVisible}
          currentPage={displayPage}
          totalPages={pages.length}
          progressPercent={progressPercent}
          chapterOrder={currentOrder}
          canGoPrev={!loading && !isPaginating && currentOrder > 1}
          canGoNext={!loading && !isPaginating && !!chapterData && currentOrder < totalChapters}
          onPrev={goToPrevChapter}
          onNext={goToNextChapter}
          fontSize={fontSize}
          onFontSizeChange={handleFontSizeChange}
          onThemeChange={handleThemeChange}
          translationService={translationService}
          onServiceChange={setTranslationService}
        />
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
        bookLanguage={bookLanguage}
        onAddToFlashLingo={handleAddToFlashLingo}
        isAddingToFlashLingo={
          currentFlashLingoTranslationId !== null &&
          transferringIds.has(currentFlashLingoTranslationId)
        }
        isAddedToFlashLingo={
          currentFlashLingoTranslationId !== null &&
          transferredIds.has(currentFlashLingoTranslationId)
        }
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
  navText: { fontSize: 16 },
  syncErrorBanner: {
    position: 'absolute',
    top: 92,
    left: 14,
    right: 14,
    zIndex: 30,
    elevation: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(58, 42, 24, 0.96)',
    borderWidth: 1,
    borderColor: 'rgba(240, 199, 122, 0.35)',
    borderRadius: 13,
    paddingVertical: 10,
    paddingHorizontal: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 7,
  },
  syncErrorContent: {
    flex: 1,
    minWidth: 0,
  },
  syncErrorTitle: {
    color: '#F7E4BE',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  syncErrorSubtitle: {
    color: 'rgba(246, 226, 192, 0.78)',
    fontSize: 11,
    lineHeight: 15,
  },
  syncRetryButton: {
    paddingVertical: 7,
    paddingHorizontal: 12,
    borderRadius: 10,
    backgroundColor: 'rgba(240, 199, 122, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(240, 199, 122, 0.4)',
  },
  syncRetryText: {
    color: '#F7E4BE',
    fontSize: 12,
    fontWeight: '800',
  },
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
