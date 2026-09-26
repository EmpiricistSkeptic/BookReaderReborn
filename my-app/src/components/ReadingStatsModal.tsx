import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Dimensions } from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { ReadingStats, formatReadingDuration } from '../hooks/useReadingStats';

const { width } = Dimensions.get('window');

interface ReadingStatsModalProps {
  visible: boolean;
  onClose: () => void;
  stats: ReadingStats;
}

interface StatCardProps {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  label: string;
  colors: [string, string];
}

const StatCard: React.FC<StatCardProps> = ({ icon, value, label, colors }) => (
  <LinearGradient colors={colors} style={styles.statCard}>
    <View style={styles.statIconCircle}>
      <Ionicons name={icon} size={18} color="#fff" />
    </View>
    <Text style={styles.statValue}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </LinearGradient>
);

const ReadingStatsModal: React.FC<ReadingStatsModalProps> = ({ visible, onClose, stats }) => {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <BlurView intensity={50} tint="dark" style={styles.overlay}>
        <View style={styles.modalContent}>
          <TouchableOpacity style={styles.closeButton} onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Ionicons name="close" size={22} color="#666" />
          </TouchableOpacity>

          <Text style={styles.title}>Statistics</Text>
          <Text style={styles.subtitle}>Your reading activity for this book</Text>

          <Text style={styles.sectionLabel}>Today</Text>
          <View style={styles.row}>
            <StatCard
              icon="time-outline"
              value={formatReadingDuration(stats.todaySeconds)}
              label="Reading time"
              colors={['#4e7ac7', '#385a94']}
            />
            <StatCard
              icon="language-outline"
              value={String(stats.todayClicks)}
              label="Words translated"
              colors={['#4e7ac7', '#385a94']}
            />
          </View>

          <Text style={styles.sectionLabel}>All time</Text>
          <View style={styles.row}>
            <StatCard
              icon="hourglass-outline"
              value={formatReadingDuration(stats.allTimeSeconds)}
              label="Total reading time"
              colors={['#8E9EAB', '#6b7a89']}
            />
            <StatCard
              icon="albums-outline"
              value={String(stats.allTimeClicks)}
              label="Total translations"
              colors={['#8E9EAB', '#6b7a89']}
            />
          </View>
        </View>
      </BlurView>
    </Modal>
  );
};

export default ReadingStatsModal;

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  modalContent: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 20,
    padding: 24,
    paddingTop: 28,
    width: width * 0.88,
    alignItems: 'stretch',
  },
  closeButton: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(0,0,0,0.06)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  title: { fontSize: 20, fontWeight: '700', color: '#2a5298', textAlign: 'center' },
  subtitle: { fontSize: 13, color: '#888', textAlign: 'center', marginTop: 4, marginBottom: 20 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#999',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 10,
    marginTop: 4,
  },
  row: { flexDirection: 'row', gap: 12, marginBottom: 18 },
  statCard: {
    flex: 1,
    borderRadius: 14,
    padding: 14,
    alignItems: 'flex-start',
  },
  statIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  statValue: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 2 },
  statLabel: { fontSize: 12, color: 'rgba(255,255,255,0.85)' },
});