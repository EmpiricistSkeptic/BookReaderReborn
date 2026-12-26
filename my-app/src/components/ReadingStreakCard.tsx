import React from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { ReadingStreakSummary } from '../services/readingActivityService';

interface ReadingStreakCardProps {
  streak: ReadingStreakSummary | null;
  loading?: boolean;
  onPress: () => void;
}

const ReadingStreakCard: React.FC<ReadingStreakCardProps> = ({
  streak,
  loading = false,
  onPress,
}) => {
  const currentStreak = streak?.current_streak ?? 0;
  const todayQualified = streak?.today?.qualified ?? false;
  const dayLabel = currentStreak === 1 ? 'day' : 'days';

  return (
    <TouchableOpacity
      style={styles.wrapper}
      onPress={onPress}
      activeOpacity={0.9}
      accessibilityRole="button"
      accessibilityLabel="Open reading activity statistics"
    >
      <LinearGradient
        colors={['rgba(38, 70, 106, 0.96)', 'rgba(14, 30, 52, 0.98)']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <LinearGradient
          colors={['#6FA8FF', '#4B7FC9']}
          style={styles.iconCircle}
        >
          <Ionicons name="flame" size={22} color="#0D1B2A" />
        </LinearGradient>

        <View style={styles.content}>
          <Text style={styles.eyebrow}>READING STREAK</Text>

          <View style={styles.valueRow}>
            {loading && !streak ? (
              <ActivityIndicator size="small" color="#DCEBFA" />
            ) : (
              <>
                <Text style={styles.value}>{currentStreak}</Text>
                <Text style={styles.unit}>{dayLabel}</Text>
              </>
            )}
          </View>
        </View>

        <View
          style={[
            styles.statusPill,
            todayQualified ? styles.statusPillDone : styles.statusPillPending,
          ]}
        >
          <Ionicons
            name={todayQualified ? 'checkmark-circle' : 'ellipse-outline'}
            size={15}
            color={todayQualified ? '#75E5A2' : '#9EC4F2'}
          />
          <Text
            style={[
              styles.statusText,
              todayQualified ? styles.statusTextDone : styles.statusTextPending,
            ]}
          >
            {todayQualified ? 'Done today' : 'Not yet today'}
          </Text>
        </View>

        <Ionicons
          name="chevron-forward"
          size={19}
          color="rgba(220, 235, 250, 0.55)"
          style={styles.chevron}
        />
      </LinearGradient>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 18,
    marginTop: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  card: {
    minHeight: 78,
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(145, 184, 231, 0.22)',
  },
  iconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  content: {
    flex: 1,
    minWidth: 0,
  },
  eyebrow: {
    color: 'rgba(201, 220, 244, 0.68)',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.1,
    marginBottom: 3,
  },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    minHeight: 27,
  },
  value: {
    color: '#F4F8FF',
    fontSize: 24,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  unit: {
    color: 'rgba(220, 235, 250, 0.75)',
    fontSize: 13,
    fontWeight: '600',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 6,
    paddingHorizontal: 9,
    borderRadius: 12,
    borderWidth: 1,
    marginLeft: 8,
  },
  statusPillDone: {
    backgroundColor: 'rgba(85, 217, 138, 0.12)',
    borderColor: 'rgba(117, 229, 162, 0.35)',
  },
  statusPillPending: {
    backgroundColor: 'rgba(111, 168, 255, 0.10)',
    borderColor: 'rgba(145, 197, 255, 0.22)',
  },
  statusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  statusTextDone: {
    color: '#9FEFC0',
  },
  statusTextPending: {
    color: '#B9D4F2',
  },
  chevron: {
    marginLeft: 4,
  },
});

export default ReadingStreakCard;
