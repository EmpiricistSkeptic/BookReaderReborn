import { useState, useEffect, useRef, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppState, AppStateStatus } from 'react-native';

// ============================================================
// useReadingStats
// ------------------------------------------------------------
// Локальная (AsyncStorage) статистика чтения конкретной книги:
//  - время чтения сегодня / за всё время
//  - клики/переводы слов сегодня / за всё время
//
// Логика полностью на фронтенде, ничего не шлётся на бэкенд.
// Ключ хранения уникален для каждой книги (bookId), поэтому
// у разных книг статистика не смешивается.
// ============================================================

const TICK_INTERVAL_MS = 20000; // как часто "тикаем" таймер и сохраняем прогресс
const STORAGE_KEY_PREFIX = 'reading_stats_';

export interface ReadingStats {
  todaySeconds: number;
  allTimeSeconds: number;
  todayClicks: number;
  allTimeClicks: number;
}

interface StoredReadingStats extends ReadingStats {
  date: string; // дата последнего обновления, формат YYYY-MM-DD
}

const getTodayDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const createEmptyStats = (): StoredReadingStats => ({
  date: getTodayDateString(),
  todaySeconds: 0,
  allTimeSeconds: 0,
  todayClicks: 0,
  allTimeClicks: 0,
});

// Если с последнего обновления наступил новый день — обнуляем
// только "сегодняшние" счётчики, allTime не трогаем никогда.
const applyDayRollover = (stored: StoredReadingStats): StoredReadingStats => {
  const today = getTodayDateString();
  if (stored.date !== today) {
    return { ...stored, date: today, todaySeconds: 0, todayClicks: 0 };
  }
  return stored;
};

const storageKey = (bookId: string | number): string => `${STORAGE_KEY_PREFIX}${bookId}`;

const loadStats = async (bookId: string | number): Promise<StoredReadingStats> => {
  try {
    const raw = await AsyncStorage.getItem(storageKey(bookId));
    if (!raw) return createEmptyStats();
    const parsed = JSON.parse(raw) as StoredReadingStats;
    return applyDayRollover(parsed);
  } catch (error) {
    console.error('Failed to load reading stats:', error);
    return createEmptyStats();
  }
};

const persistStats = async (bookId: string | number, stats: StoredReadingStats): Promise<void> => {
  try {
    await AsyncStorage.setItem(storageKey(bookId), JSON.stringify(stats));
  } catch (error) {
    console.error('Failed to save reading stats:', error);
  }
};

const toPublicStats = (stored: StoredReadingStats): ReadingStats => ({
  todaySeconds: stored.todaySeconds,
  allTimeSeconds: stored.allTimeSeconds,
  todayClicks: stored.todayClicks,
  allTimeClicks: stored.allTimeClicks,
});

export function useReadingStats(bookId: string | number | undefined) {
  const [stats, setStats] = useState<ReadingStats>({
    todaySeconds: 0,
    allTimeSeconds: 0,
    todayClicks: 0,
    allTimeClicks: 0,
  });
  const [isLoaded, setIsLoaded] = useState<boolean>(false);

  const statsRef = useRef<StoredReadingStats>(createEmptyStats());
  const lastTickTimestampRef = useRef<number>(Date.now());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const appStateRef = useRef<AppStateStatus>(AppState.currentState);

  const applyTimeDelta = useCallback((deltaSeconds: number) => {
    if (deltaSeconds <= 0) return;
    statsRef.current = applyDayRollover(statsRef.current);
    statsRef.current = {
      ...statsRef.current,
      todaySeconds: statsRef.current.todaySeconds + deltaSeconds,
      allTimeSeconds: statsRef.current.allTimeSeconds + deltaSeconds,
    };
    setStats(toPublicStats(statsRef.current));
  }, []);

  const flush = useCallback(
    (extraDeltaSeconds: number = 0) => {
      if (extraDeltaSeconds > 0) applyTimeDelta(extraDeltaSeconds);
      if (bookId === undefined) return;
      persistStats(bookId, statsRef.current);
    },
    [applyTimeDelta, bookId]
  );

  const tick = useCallback(() => {
    const now = Date.now();
    const deltaSeconds = Math.floor((now - lastTickTimestampRef.current) / 1000);
    lastTickTimestampRef.current = now;
    flush(deltaSeconds);
  }, [flush]);

  const startTimer = useCallback(() => {
    lastTickTimestampRef.current = Date.now();
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(tick, TICK_INTERVAL_MS);
  }, [tick]);

  const stopTimer = useCallback(
    (shouldFlush: boolean = true) => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      if (shouldFlush) {
        const now = Date.now();
        const deltaSeconds = Math.floor((now - lastTickTimestampRef.current) / 1000);
        lastTickTimestampRef.current = now;
        flush(deltaSeconds);
      }
    },
    [flush]
  );

  // Загрузка сохранённой статистики при монтировании / смене книги
  // + подписка на AppState, чтобы не считать время, пока приложение
  // свёрнуто (звонок, домой и т.д.) — иначе статистика будет врать.
  useEffect(() => {
    if (bookId === undefined) return;
    let isCancelled = false;
    setIsLoaded(false);

    loadStats(bookId).then((loaded) => {
      if (isCancelled) return;
      statsRef.current = loaded;
      setStats(toPublicStats(loaded));
      setIsLoaded(true);
      startTimer();
    });

    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      const previousState = appStateRef.current;
      appStateRef.current = nextState;

      if (previousState === 'active' && nextState !== 'active') {
        stopTimer(true);
      } else if (previousState !== 'active' && nextState === 'active') {
        startTimer();
      }
    });

    return () => {
      isCancelled = true;
      subscription.remove();
      stopTimer(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  // Вызывать при каждом тапе по слову (валидному, непустому).
  // Считаем именно факт клика пользователя, а не то, был ли
  // это новый перевод на бэкенде или отдан из кэша — с точки
  // зрения статистики чтения это одно и то же действие.
  const recordWordClick = useCallback(() => {
    statsRef.current = applyDayRollover(statsRef.current);
    statsRef.current = {
      ...statsRef.current,
      todayClicks: statsRef.current.todayClicks + 1,
      allTimeClicks: statsRef.current.allTimeClicks + 1,
    };
    setStats(toPublicStats(statsRef.current));
    if (bookId !== undefined) {
      persistStats(bookId, statsRef.current);
    }
  }, [bookId]);

  return { stats, recordWordClick, isLoaded };
}

// Форматирование секунд в человекочитаемый вид: "1h 24m", "37m", "< 1m"
export const formatReadingDuration = (totalSeconds: number): string => {
  const totalMinutes = Math.floor(totalSeconds / 60);
  if (totalMinutes < 1) return '< 1m';

  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (hours === 0) return `${minutes}m`;
  if (minutes === 0) return `${hours}h`;
  return `${hours}h ${minutes}m`;
};