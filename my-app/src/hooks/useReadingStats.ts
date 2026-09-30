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

const TICK_INTERVAL_MS = 20000;
const STORAGE_KEY_PREFIX = 'reading_stats_';
const MINIMUM_STATS_SECONDS = 60;

export interface ReadingStats {
  todaySeconds: number;
  allTimeSeconds: number;
  todayClicks: number;
  allTimeClicks: number;
}

interface StoredReadingStats extends ReadingStats {
  date: string;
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

const applyDayRollover = (
  stored: StoredReadingStats
): StoredReadingStats => {
  const today = getTodayDateString();

  if (stored.date !== today) {
    return {
      ...stored,
      date: today,
      todaySeconds: 0,
      todayClicks: 0,
    };
  }

  return stored;
};

const storageKey = (
  bookId: string | number
): string => {
  return `${STORAGE_KEY_PREFIX}${bookId}`;
};

const loadStats = async (
  bookId: string | number
): Promise<StoredReadingStats> => {
  try {
    const raw = await AsyncStorage.getItem(
      storageKey(bookId)
    );

    if (!raw) {
      return createEmptyStats();
    }

    const parsed =
      JSON.parse(raw) as StoredReadingStats;

    return applyDayRollover(parsed);
  } catch (error) {
    console.error(
      'Failed to load reading stats:',
      error
    );

    return createEmptyStats();
  }
};

const persistStats = async (
  bookId: string | number,
  stats: StoredReadingStats
): Promise<void> => {
  try {
    await AsyncStorage.setItem(
      storageKey(bookId),
      JSON.stringify(stats)
    );
  } catch (error) {
    console.error(
      'Failed to save reading stats:',
      error
    );
  }
};

const toPublicStats = (
  stored: StoredReadingStats
): ReadingStats => ({
  todaySeconds: stored.todaySeconds,
  allTimeSeconds: stored.allTimeSeconds,
  todayClicks: stored.todayClicks,
  allTimeClicks: stored.allTimeClicks,
});

export function useReadingStats(
  bookId: string | number | undefined
) {
  const [stats, setStats] =
    useState<ReadingStats>({
      todaySeconds: 0,
      allTimeSeconds: 0,
      todayClicks: 0,
      allTimeClicks: 0,
    });

  const [isLoaded, setIsLoaded] =
    useState<boolean>(false);

  const statsRef =
    useRef<StoredReadingStats>(
      createEmptyStats()
    );

  // Истина для lifecycle-логики.
  // Не даём сохранять stats до завершения loadStats().
  const statsLoadedRef =
    useRef<boolean>(false);

  const lastTickTimestampRef =
    useRef<number>(Date.now());

  const intervalRef =
    useRef<ReturnType<typeof setInterval> | null>(
      null
    );

  const appStateRef =
    useRef<AppStateStatus>(
      AppState.currentState
    );

  const applyTimeDelta = useCallback(
    (deltaSeconds: number) => {
      if (deltaSeconds <= 0) return;

      statsRef.current =
        applyDayRollover(
          statsRef.current
        );

      statsRef.current = {
        ...statsRef.current,
        todaySeconds:
          statsRef.current.todaySeconds +
          deltaSeconds,
        allTimeSeconds:
          statsRef.current.allTimeSeconds +
          deltaSeconds,
      };

      setStats(
        toPublicStats(
          statsRef.current
        )
      );
    },
    []
  );

  const flush = useCallback(
    (extraDeltaSeconds: number = 0) => {
      // Никаких записей до окончания loadStats().
      if (!statsLoadedRef.current) {
        return;
      }

      if (extraDeltaSeconds > 0) {
        applyTimeDelta(extraDeltaSeconds);
      }

      if (bookId === undefined) {
        return;
      }

      persistStats(
        bookId,
        statsRef.current
      );
    },
    [applyTimeDelta, bookId]
  );

  const tick = useCallback(() => {
    // Пока stats не загружены, таймер не должен работать.
    if (!statsLoadedRef.current) {
      return;
    }

    // Дополнительная защита:
    // если приложение не активно, время не считаем.
    if (appStateRef.current !== 'active') {
      return;
    }

    const now = Date.now();

    const deltaSeconds = Math.floor(
      (now -
        lastTickTimestampRef.current) /
        1000
    );

    lastTickTimestampRef.current = now;

    flush(deltaSeconds);
  }, [flush]);

  const startTimer = useCallback(() => {
    // Нельзя запускать таймер до загрузки статистики.
    if (!statsLoadedRef.current) {
      return;
    }

    // Нельзя запускать таймер в background.
    if (appStateRef.current !== 'active') {
      return;
    }

    lastTickTimestampRef.current =
      Date.now();

    if (intervalRef.current) {
      clearInterval(
        intervalRef.current
      );
    }

    intervalRef.current =
      setInterval(
        tick,
        TICK_INTERVAL_MS
      );
  }, [tick]);

  const stopTimer = useCallback(
    (shouldFlush: boolean = true) => {
      if (intervalRef.current) {
        clearInterval(
          intervalRef.current
        );

        intervalRef.current = null;
      }

      // Если статистика ещё не загружена,
      // сохранять нечего и опасно.
      if (
        shouldFlush &&
        statsLoadedRef.current
      ) {
        const now = Date.now();

        const deltaSeconds = Math.floor(
          (now -
            lastTickTimestampRef.current) /
            1000
        );

        lastTickTimestampRef.current =
          now;

        flush(deltaSeconds);
      }
    },
    [flush]
  );

  // ==========================================================
  // Загрузка статистики + AppState
  // ==========================================================

  useEffect(() => {
    if (bookId === undefined) {
      return;
    }

    let isCancelled = false;

    // Новый bookId = новая загрузка.
    statsLoadedRef.current = false;

    setIsLoaded(false);

    loadStats(bookId).then(
      (loaded) => {
        if (isCancelled) {
          return;
        }

        statsRef.current = loaded;

        setStats(
          toPublicStats(loaded)
        );

        // Только теперь разрешаем таймер
        // и сохранение.
        statsLoadedRef.current = true;

        setIsLoaded(true);

        // Запускаем таймер только если
        // приложение реально активно.
        if (
          appStateRef.current ===
          'active'
        ) {
          startTimer();
        }
      }
    );

    const subscription =
      AppState.addEventListener(
        'change',
        (
          nextState: AppStateStatus
        ) => {
          const previousState =
            appStateRef.current;

          appStateRef.current =
            nextState;

          // ==================================================
          // ACTIVE -> BACKGROUND / INACTIVE
          // ==================================================

          if (
            previousState ===
              'active' &&
            nextState !== 'active'
          ) {
            // stopTimer сам проверит,
            // загружена ли статистика.
            stopTimer(true);

            return;
          }

          // ==================================================
          // BACKGROUND / INACTIVE -> ACTIVE
          // ==================================================

          if (
            previousState !==
              'active' &&
            nextState === 'active'
          ) {
            // Если загрузка ещё не завершилась,
            // startTimer ничего не сделает.
            startTimer();
          }
        }
      );

    return () => {
      isCancelled = true;

      subscription.remove();

      // К моменту cleanup statsLoadedRef может быть false.
      // Тогда stopTimer не запишет пустые данные.
      stopTimer(true);
    };

    // bookId — намеренная единственная зависимость.
    // ========================================================
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookId]);

  // ==========================================================
  // Клик по слову
  // ==========================================================

  const recordWordClick =
    useCallback(() => {
      // Теоретически пользователь не должен успеть
      // вызвать это до загрузки, но защита не помешает.
      if (!statsLoadedRef.current) {
        return;
      }

      statsRef.current =
        applyDayRollover(
          statsRef.current
        );

      statsRef.current = {
        ...statsRef.current,

        todayClicks:
          statsRef.current.todayClicks +
          1,

        allTimeClicks:
          statsRef.current.allTimeClicks +
          1,
      };

      setStats(
        toPublicStats(
          statsRef.current
        )
      );

      if (bookId !== undefined) {
        persistStats(
          bookId,
          statsRef.current
        );
      }
    }, [bookId]);

  // ==========================================================
  // Защита от слишком маленькой выборки.
  // Статистика, зависящая от времени чтения,
  // становится доступна только после 1 минуты.
  // ==========================================================

  const hasEnoughData =
    stats.allTimeSeconds >=
    MINIMUM_STATS_SECONDS;

  return {
    stats,
    recordWordClick,
    isLoaded,
    hasEnoughData,
  };
};

// ============================================================
// Форматирование времени
// ============================================================

export const formatReadingDuration = (
  totalSeconds: number
): string => {
  const totalMinutes = Math.floor(
    totalSeconds / 60
  );

  if (totalSeconds === 0) {
    return '0m';
  }

  if (totalMinutes < 1) {
    return '< 1m';
  }

  const hours = Math.floor(
    totalMinutes / 60
  );

  const minutes =
    totalMinutes % 60;

  if (hours === 0) {
    return `${minutes}m`;
  }

  if (minutes === 0) {
    return `${hours}h`;
  }

  return `${hours}h ${minutes}m`;
};