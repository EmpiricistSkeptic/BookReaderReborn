import AsyncStorage from '@react-native-async-storage/async-storage';

import { apiRequest } from './apiService';

const DEVICE_ID_STORAGE_KEY = 'booklingo.device_id';

const TIMEZONE_ALIASES: Record<string, string> = {
  'Europe/Kiev': 'Europe/Kyiv',
};

export function normalizeTimezoneIdentifier(timezone: string): string {
  const trimmed = timezone.trim();
  return TIMEZONE_ALIASES[trimmed] ?? trimmed;
}

export type ReadingNavigationType =
  | 'page_forward'
  | 'page_backward'
  | 'chapter_change'
  | 'other_navigation';

export interface ReadingStreakToday {
  date: string;
  qualified: boolean;
}

export interface ReadingStreakDay {
  date: string;
  qualified: boolean;
}

export interface ReadingStreakSummary {
  timezone: string;
  today: ReadingStreakToday;
  current_streak: number;
  longest_streak: number;
  total_qualifying_days: number;
  last_qualified_date: string | null;
  recent_days: ReadingStreakDay[];
}

export interface ReadingActivityDay {
  date: string;
  qualified: boolean;
  event_count: number;
}

export interface MonthlyReadingActivity {
  timezone: string;
  year: number;
  month: number;
  days: ReadingActivityDay[];
}

export interface PositionChangeRequest {
  event_id: string;
  chapter_order: number;
  last_read_page: number;
  navigation_type: ReadingNavigationType;
  timezone: string;
  device_id?: string;
  previous_chapter_order: number;
  previous_last_read_page: number;
}

export interface PositionChangeResponse {
  accepted: boolean;
  created: boolean;
  already_processed: boolean;
  reason: string;
  local_date: string;
  day_qualified: boolean;
  event?: Record<string, unknown> | null;
  streak?: ReadingStreakSummary;
}

let cachedDeviceId: string | null = null;

export function generateUuidV4(): string {
  const cryptoApi = (globalThis as {
    crypto?: { randomUUID?: () => string };
  }).crypto;

  if (typeof cryptoApi?.randomUUID === 'function') {
    return cryptoApi.randomUUID();
  }

  const bytes = Array.from({ length: 16 }, () =>
    Math.floor(Math.random() * 256)
  );

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = bytes.map((byte) => byte.toString(16).padStart(2, '0'));

  return [
    hex.slice(0, 4).join(''),
    hex.slice(4, 6).join(''),
    hex.slice(6, 8).join(''),
    hex.slice(8, 10).join(''),
    hex.slice(10, 16).join(''),
  ].join('-');
}

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) {
    return cachedDeviceId;
  }

  try {
    const stored = await AsyncStorage.getItem(DEVICE_ID_STORAGE_KEY);
    if (stored && stored.trim().length > 0) {
      cachedDeviceId = stored;
      return stored;
    }

    const generated = generateUuidV4();
    await AsyncStorage.setItem(DEVICE_ID_STORAGE_KEY, generated);
    cachedDeviceId = generated;
    return generated;
  } catch (error) {
    console.warn('[ReadingStreak] Failed to persist device id:', error);
    const generated = generateUuidV4();
    cachedDeviceId = generated;
    return generated;
  }
}

export function getDeviceTimezone(): string {
  try {
    const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (typeof timezone === 'string' && timezone.trim().length > 0) {
      return normalizeTimezoneIdentifier(timezone);
    }
  } catch (error) {
    console.warn('[ReadingStreak] Failed to resolve device timezone:', error);
  }

  return 'UTC';
}

function isRetryableRequestError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return (
    error.message.includes('Network error') ||
    error.message.includes('Request timed out') ||
    error.message === 'AUTH_REFRESH_UNAVAILABLE'
  );
}

function delay(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Submits one genuine navigation event. The caller owns the event_id and must
 * pass the same payload on retry; this helper only retries immediately within
 * the current request attempt (no offline queue).
 */
export async function submitPositionChange(
  bookId: string | number,
  payload: PositionChangeRequest,
  maxRetries = 2
): Promise<PositionChangeResponse> {
  let attempt = 0;

  while (true) {
    try {
      const result = await apiRequest<PositionChangeResponse>(
        `/books/${bookId}/position_changes/?include_streak=false`,
        'POST',
        payload
      );

      if (!result) {
        throw new Error('Empty position change response');
      }

      return result;
    } catch (error) {
      if (attempt < maxRetries && isRetryableRequestError(error)) {
        attempt += 1;
        await delay(300 * attempt);
        continue;
      }

      throw error;
    }
  }
}

export async function fetchReadingStreak(): Promise<ReadingStreakSummary> {
  const result = await apiRequest<ReadingStreakSummary>(
    '/reading/streak/',
    'GET'
  );

  if (!result || typeof result.current_streak !== 'number') {
    throw new Error('Invalid reading streak response');
  }

  return result;
}

export async function fetchReadingActivityMonth(
  year: number,
  month: number
): Promise<MonthlyReadingActivity> {
  const monthParam = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
  const result = await apiRequest<MonthlyReadingActivity>(
    `/reading/activity/?month=${monthParam}`,
    'GET'
  );

  if (!result || !Array.isArray(result.days)) {
    throw new Error('Invalid reading activity response');
  }

  return result;
}
