import React, { useCallback, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import {
  fetchReadingActivityMonth,
  fetchReadingStreak,
  MonthlyReadingActivity,
  ReadingStreakSummary,
} from '../services/readingActivityService';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const WEEKDAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

interface MonthKey {
  year: number;
  month: number;
}

interface CalendarCell {
  date: string;
  qualified: boolean;
  eventCount: number;
  dayNumber: number;
}

interface StatTileProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  suffix?: string;
  tone?: 'default' | 'success' | 'pending';
}

const StatTile: React.FC<StatTileProps> = ({
  icon,
  label,
  value,
  suffix,
  tone = 'default',
}) => (
  <View style={styles.statTile}>
    <View
      style={[
        styles.statIconCircle,
        tone === 'success' && styles.statIconCircleSuccess,
        tone === 'pending' && styles.statIconCirclePending,
      ]}
    >
      <Ionicons
        name={icon}
        size={17}
        color={
          tone === 'success'
            ? '#75E5A2'
            : tone === 'pending'
              ? '#A9CCFF'
              : '#AFC9E6'
        }
      />
    </View>
    <Text style={styles.statLabel} numberOfLines={1}>
      {label}
    </Text>
    <View style={styles.statValueRow}>
      <Text
        style={[
          styles.statValue,
          tone === 'success' && styles.statValueSuccess,
          tone === 'pending' && styles.statValuePending,
        ]}
        numberOfLines={1}
      >
        {value}
      </Text>
      {suffix ? <Text style={styles.statSuffix}>{suffix}</Text> : null}
    </View>
  </View>
);

const ReadingActivitySection: React.FC = () => {
  const [streak, setStreak] = useState<ReadingStreakSummary | null>(null);
  const [activity, setActivity] = useState<MonthlyReadingActivity | null>(null);
  const [calendarMonth, setCalendarMonth] = useState<MonthKey>(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1 };
  });
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const monthRef = useRef<MonthKey>(calendarMonth);
  const requestVersionRef = useRef<number>(0);
  const initialMonthResolvedRef = useRef<boolean>(false);

  const getErrorMessage = (caught: unknown): string =>
    caught instanceof Error && caught.message
      ? caught.message
      : 'Failed to load reading activity';

  const loadReadingData = useCallback(async (forcedMonth?: MonthKey) => {
    const version = ++requestVersionRef.current;
    setLoading(true);
    setError(null);

    try {
      const summary = await fetchReadingStreak();
      let targetMonth = forcedMonth ?? monthRef.current;

      if (
        !forcedMonth &&
        !initialMonthResolvedRef.current &&
        summary.today?.date
      ) {
        initialMonthResolvedRef.current = true;
        const [year, month] = summary.today.date.split('-').map(Number);
        if (Number.isFinite(year) && Number.isFinite(month)) {
          targetMonth = { year, month };
          monthRef.current = targetMonth;
          setCalendarMonth(targetMonth);
        }
      }

      const monthData = await fetchReadingActivityMonth(
        targetMonth.year,
        targetMonth.month
      );

      if (version !== requestVersionRef.current) {
        return;
      }

      setStreak(summary);
      setActivity(monthData);
    } catch (caught) {
      if (version !== requestVersionRef.current) {
        return;
      }
      setError(getErrorMessage(caught));
    } finally {
      if (version === requestVersionRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadReadingData();
      return () => {
        requestVersionRef.current += 1;
      };
    }, [loadReadingData])
  );

  const changeMonth = useCallback((delta: number) => {
    const current = monthRef.current;
    let month = current.month + delta;
    let year = current.year;

    if (month < 1) {
      month = 12;
      year -= 1;
    } else if (month > 12) {
      month = 1;
      year += 1;
    }

    const target: MonthKey = { year, month };
    monthRef.current = target;
    setCalendarMonth(target);
    setActivity(null);
    setError(null);
    setLoading(true);

    const version = ++requestVersionRef.current;
    void (async () => {
      try {
        const data = await fetchReadingActivityMonth(year, month);
        if (version !== requestVersionRef.current) {
          return;
        }
        setActivity(data);
      } catch (caught) {
        if (version !== requestVersionRef.current) {
          return;
        }
        setError(getErrorMessage(caught));
      } finally {
        if (version === requestVersionRef.current) {
          setLoading(false);
        }
      }
    })();
  }, []);

  const calendarCells = useMemo<(CalendarCell | null)[]>(() => {
    if (!activity || activity.days.length === 0) {
      return [];
    }

    const [firstYear, firstMonth, firstDay] = activity.days[0].date
      .split('-')
      .map(Number);
    const leadingEmptyCells = new Date(
      Date.UTC(firstYear, firstMonth - 1, firstDay)
    ).getUTCDay();

    const cells: (CalendarCell | null)[] = Array.from(
      { length: leadingEmptyCells },
      () => null
    );

    for (const day of activity.days) {
      cells.push({
        date: day.date,
        qualified: day.qualified,
        eventCount: day.event_count,
        dayNumber: Number(day.date.slice(8, 10)),
      });
    }

    while (cells.length % 7 !== 0) {
      cells.push(null);
    }

    return cells;
  }, [activity]);

  const todayDate = streak?.today?.date;
  const todayQualified = streak?.today?.qualified ?? false;
  const monthLabel = `${MONTH_NAMES[calendarMonth.month - 1]} ${calendarMonth.year}`;

  return (
    <View style={styles.container}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Reading Activity</Text>
        {streak?.timezone ? (
          <View style={styles.timezoneChip}>
            <Ionicons name="globe-outline" size={12} color="#AFC9E6" />
            <Text style={styles.timezoneText} numberOfLines={1}>
              {streak.timezone}
            </Text>
          </View>
        ) : null}
      </View>

      {loading && !streak ? (
        <View style={styles.centerBlock}>
          <ActivityIndicator size="small" color="#AFC9E6" />
          <Text style={styles.helperText}>Loading reading activity...</Text>
        </View>
      ) : null}

      {error && !streak ? (
        <View style={styles.errorBlock}>
          <Ionicons name="cloud-offline-outline" size={22} color="#E9B7A5" />
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => void loadReadingData(monthRef.current)}
            activeOpacity={0.85}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {streak ? (
        <>
          <View style={styles.statsRow}>
            <StatTile
              icon="flame-outline"
              label="Current streak"
              value={String(streak.current_streak)}
              suffix={streak.current_streak === 1 ? 'day' : 'days'}
            />
            <StatTile
              icon="trophy-outline"
              label="Longest streak"
              value={String(streak.longest_streak)}
              suffix={streak.longest_streak === 1 ? 'day' : 'days'}
            />
          </View>

          <View style={styles.statsRow}>
            <StatTile
              icon="calendar-outline"
              label="Total reading days"
              value={String(streak.total_qualifying_days)}
              suffix="days"
            />
            <StatTile
              icon={todayQualified ? 'checkmark-circle' : 'ellipse-outline'}
              label="Today"
              value={todayQualified ? 'Done' : 'Not yet'}
              tone={todayQualified ? 'success' : 'pending'}
            />
          </View>
        </>
      ) : null}

      {error && streak ? (
        <View style={styles.inlineErrorBlock}>
          <Text style={styles.errorText}>{error}</Text>
          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => void loadReadingData(monthRef.current)}
            activeOpacity={0.85}
          >
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.calendarCard}>
        <View style={styles.calendarHeader}>
          <TouchableOpacity
            style={styles.monthButton}
            onPress={() => changeMonth(-1)}
            activeOpacity={0.8}
            accessibilityLabel="Previous month"
          >
            <Ionicons name="chevron-back" size={20} color="#DCEBFA" />
          </TouchableOpacity>

          <Text style={styles.monthTitle}>{monthLabel}</Text>

          <TouchableOpacity
            style={styles.monthButton}
            onPress={() => changeMonth(1)}
            activeOpacity={0.8}
            accessibilityLabel="Next month"
          >
            <Ionicons name="chevron-forward" size={20} color="#DCEBFA" />
          </TouchableOpacity>
        </View>

        <View style={styles.weekdayRow}>
          {WEEKDAY_LABELS.map((label, index) => (
            <Text key={`${label}-${index}`} style={styles.weekdayText}>
              {label}
            </Text>
          ))}
        </View>

        {loading && !activity ? (
          <View style={styles.calendarLoading}>
            <ActivityIndicator size="small" color="#AFC9E6" />
          </View>
        ) : activity ? (
          <View style={styles.daysGrid}>
            {calendarCells.map((cell, index) => {
              if (!cell) {
                return (
                  <View
                    key={`empty-${index}`}
                    style={styles.dayCellOuter}
                  />
                );
              }

              const isToday = todayDate === cell.date;

              return (
                <View key={cell.date} style={styles.dayCellOuter}>
                  <View
                    style={[
                      styles.dayCell,
                      cell.qualified && styles.dayCellQualified,
                      isToday && styles.dayCellToday,
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        cell.qualified && styles.dayTextQualified,
                      ]}
                    >
                      {cell.dayNumber}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.calendarLoading}>
            <Text style={styles.helperText}>No activity for this month</Text>
          </View>
        )}

        <View style={styles.legendRow}>
          <View style={styles.legendDotQualified} />
          <Text style={styles.legendText}>Reading day completed</Text>
          <View style={styles.legendDotEmpty} />
          <Text style={styles.legendText}>No activity</Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0F1D2F',
    borderRadius: 16,
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.16)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    gap: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#EAF2FF',
    flexShrink: 1,
  },
  timezoneChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(66,106,154,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.16)',
    maxWidth: 150,
  },
  timezoneText: {
    color: 'rgba(220,235,250,0.72)',
    fontSize: 10.5,
    fontWeight: '600',
  },
  centerBlock: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  helperText: {
    color: 'rgba(220,235,250,0.58)',
    fontSize: 12.5,
  },
  errorBlock: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 8,
  },
  inlineErrorBlock: {
    alignItems: 'center',
    marginBottom: 12,
    gap: 8,
  },
  errorText: {
    color: '#E9B7A5',
    fontSize: 12.5,
    textAlign: 'center',
  },
  retryButton: {
    paddingVertical: 7,
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: 'rgba(111,168,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(145,197,255,0.25)',
  },
  retryButtonText: {
    color: '#DCEBFA',
    fontSize: 12.5,
    fontWeight: '700',
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  statTile: {
    flex: 1,
    backgroundColor: '#16263B',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.12)',
    minWidth: 0,
  },
  statIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(66,106,154,0.22)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  statIconCircleSuccess: {
    backgroundColor: 'rgba(85,217,138,0.12)',
  },
  statIconCirclePending: {
    backgroundColor: 'rgba(111,168,255,0.12)',
  },
  statLabel: {
    color: 'rgba(220,235,250,0.62)',
    fontSize: 11.5,
    fontWeight: '600',
    marginBottom: 4,
  },
  statValueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 4,
  },
  statValue: {
    color: '#F4F8FF',
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  statValueSuccess: {
    color: '#9FEFC0',
  },
  statValuePending: {
    color: '#B9D4F2',
  },
  statSuffix: {
    color: 'rgba(220,235,250,0.62)',
    fontSize: 11.5,
    fontWeight: '600',
  },
  calendarCard: {
    backgroundColor: '#0D1B2A',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.12)',
    marginTop: 4,
  },
  calendarHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  monthButton: {
    width: 34,
    height: 34,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.1)',
  },
  monthTitle: {
    color: '#F4F8FF',
    fontSize: 15,
    fontWeight: '700',
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: 6,
  },
  weekdayText: {
    width: '14.2857%',
    textAlign: 'center',
    color: 'rgba(220,235,250,0.45)',
    fontSize: 11,
    fontWeight: '700',
  },
  calendarLoading: {
    paddingVertical: 26,
    alignItems: 'center',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCellOuter: {
    width: '14.2857%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  dayCell: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.10)',
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  dayCellQualified: {
    backgroundColor: 'rgba(85,217,138,0.22)',
    borderColor: 'rgba(117,229,162,0.55)',
  },
  dayCellToday: {
    borderColor: '#A9CCFF',
    borderWidth: 1.5,
  },
  dayText: {
    color: 'rgba(220,235,250,0.45)',
    fontSize: 12,
    fontWeight: '600',
  },
  dayTextQualified: {
    color: '#DFFFEA',
    fontWeight: '800',
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  legendDotQualified: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: 'rgba(85,217,138,0.65)',
    borderWidth: 1,
    borderColor: 'rgba(117,229,162,0.75)',
  },
  legendDotEmpty: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.18)',
    marginLeft: 6,
  },
  legendText: {
    color: 'rgba(220,235,250,0.55)',
    fontSize: 10.5,
  },
});

export default ReadingActivitySection;
