import React, { useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  Dimensions,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import {
  ReadingStats,
  formatReadingDuration,
} from '../hooks/useReadingStats';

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

const StatCard: React.FC<StatCardProps> = ({
  icon,
  value,
  label,
  colors,
}) => (
  <LinearGradient
    colors={colors}
    start={{ x: 0, y: 0 }}
    end={{ x: 1, y: 1 }}
    style={styles.statCard}
  >
    <View style={styles.statCardTop}>
      <View style={styles.statIconCircle}>
        <Ionicons
          name={icon}
          size={17}
          color="#fff"
        />
      </View>

      <Ionicons
        name="stats-chart-outline"
        size={15}
        color="rgba(255,255,255,0.35)"
      />
    </View>

    <Text
      style={styles.statValue}
      numberOfLines={1}
      adjustsFontSizeToFit
    >
      {value}
    </Text>

    <Text style={styles.statLabel}>
      {label}
    </Text>
  </LinearGradient>
);

const ReadingStatsModal: React.FC<ReadingStatsModalProps> = ({
  visible,
  onClose,
  stats,
}) => {
  const allTimeReadingHours = stats.allTimeSeconds / 3600;

  const translationsPerHour = useMemo(() => {
    if (stats.allTimeSeconds <= 0 || stats.allTimeClicks <= 0) {
      return '0';
    }

    return (
      stats.allTimeClicks /
      (stats.allTimeSeconds / 3600)
    ).toFixed(1);
  }, [stats.allTimeSeconds, stats.allTimeClicks]);

  const averageSecondsPerTranslation = useMemo(() => {
    if (stats.allTimeClicks <= 0) {
      return '—';
    }

    const seconds =
      stats.allTimeSeconds /
      stats.allTimeClicks;

    if (seconds < 60) {
      return `${Math.round(seconds)}s`;
    }

    return `${Math.round(seconds / 60)}m`;
  }, [stats.allTimeSeconds, stats.allTimeClicks]);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <BlurView
        intensity={65}
        tint="dark"
        style={styles.overlay}
      >
        <View style={styles.modalShell}>

          {/* ================================================= */}
          {/* HEADER                                           */}
          {/* ================================================= */}

          <LinearGradient
            colors={['#1e3c72', '#2a5298']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.hero}
          >
            <View style={styles.heroGlowOne} />
            <View style={styles.heroGlowTwo} />

            <View style={styles.heroIcon}>
              <Ionicons
                name="book-outline"
                size={25}
                color="#fff"
              />
            </View>

            <View style={styles.heroTextBlock}>
              <Text style={styles.heroTitle}>
                Reading Statistics
              </Text>

              <Text style={styles.heroSubtitle}>
                Your activity for this book
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeButtonHero}
              onPress={onClose}
              hitSlop={{
                top: 10,
                bottom: 10,
                left: 10,
                right: 10,
              }}
            >
              <Ionicons
                name="close"
                size={20}
                color="#fff"
              />
            </TouchableOpacity>
          </LinearGradient>

          {/* ================================================= */}
          {/* CONTENT                                          */}
          {/* ================================================= */}

          <View style={styles.content}>

            {/* TODAY */}

            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>
                  Today
                </Text>

                <Text style={styles.sectionSubtitle}>
                  Your activity today
                </Text>
              </View>

              <View style={styles.sectionDot} />
            </View>

            <View style={styles.row}>
              <StatCard
                icon="time-outline"
                value={formatReadingDuration(
                  stats.todaySeconds
                )}
                label="Reading time"
                colors={[
                  '#4e7ac7',
                  '#385a94',
                ]}
              />

              <StatCard
                icon="language-outline"
                value={String(
                  stats.todayClicks
                )}
                label="Words translated"
                colors={[
                  '#426fbd',
                  '#304f87',
                ]}
              />
            </View>

            {/* ALL TIME */}

            <View
              style={[
                styles.sectionHeader,
                styles.allTimeHeader,
              ]}
            >
              <View>
                <Text style={styles.sectionTitle}>
                  All time
                </Text>

                <Text style={styles.sectionSubtitle}>
                  Since you started this book
                </Text>
              </View>

              <View
                style={[
                  styles.sectionDot,
                  styles.sectionDotDark,
                ]}
              />
            </View>

            <View style={styles.row}>
              <StatCard
                icon="hourglass-outline"
                value={formatReadingDuration(
                  stats.allTimeSeconds
                )}
                label="Total reading time"
                colors={[
                  '#697b8c',
                  '#4f6172',
                ]}
              />

              <StatCard
                icon="albums-outline"
                value={String(
                  stats.allTimeClicks
                )}
                label="Total translations"
                colors={[
                  '#788999',
                  '#5d6e7f',
                ]}
              />
            </View>

            {/* INSIGHTS */}

            <View style={styles.insightBox}>
              <View style={styles.insightHeader}>
                <View style={styles.insightIcon}>
                  <Ionicons
                    name="sparkles-outline"
                    size={17}
                    color="#2a5298"
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.insightTitle}>
                    Reading insights
                  </Text>

                  <Text style={styles.insightSubtitle}>
                    Based on your activity
                  </Text>
                </View>
              </View>

              <View style={styles.insightDivider} />

              <View style={styles.insightRow}>
                <View>
                  <Text style={styles.insightValue}>
                    {translationsPerHour}
                  </Text>

                  <Text style={styles.insightLabel}>
                    translations / hour
                  </Text>
                </View>

                <View style={styles.insightSeparator} />

                <View>
                  <Text style={styles.insightValue}>
                    {averageSecondsPerTranslation}
                  </Text>

                  <Text style={styles.insightLabel}>
                    average per translation
                  </Text>
                </View>
              </View>
            </View>

            {/* FOOTER */}

            <View style={styles.footer}>
              <Ionicons
                name="information-circle-outline"
                size={15}
                color="#9aa4ad"
              />

              <Text style={styles.footerText}>
                Statistics are calculated from your
                reading activity in this book.
              </Text>
            </View>
          </View>
        </View>
      </BlurView>
    </Modal>
  );
};

export default ReadingStatsModal;

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },

  modalShell: {
    width: width * 0.9,
    maxWidth: 420,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: '#f7f8fa',

    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 14,
    },
    shadowOpacity: 0.28,
    shadowRadius: 24,
    elevation: 18,
  },

  // ========================================================
  // HERO
  // ========================================================

  hero: {
    minHeight: 96,
    paddingHorizontal: 18,
    paddingVertical: 18,
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    overflow: 'hidden',
  },

  heroGlowOne: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(255,255,255,0.06)',
    right: -30,
    top: -60,
  },

  heroGlowTwo: {
    position: 'absolute',
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(255,255,255,0.04)',
    left: -35,
    bottom: -50,
  },

  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor:
      'rgba(255,255,255,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 13,
  },

  heroTextBlock: {
    flex: 1,
  },

  heroTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.2,
  },

  heroSubtitle: {
    marginTop: 4,
    fontSize: 12,
    color: 'rgba(255,255,255,0.72)',
  },

  closeButtonHero: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor:
      'rgba(255,255,255,0.14)',
  },

  // ========================================================
  // CONTENT
  // ========================================================

  content: {
    padding: 18,
    paddingTop: 20,
  },

  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 11,
  },

  allTimeHeader: {
    marginTop: 4,
  },

  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#26384a',
    letterSpacing: 0.1,
  },

  sectionSubtitle: {
    marginTop: 2,
    fontSize: 11,
    color: '#98a2ac',
  },

  sectionDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#4e7ac7',
  },

  sectionDotDark: {
    backgroundColor: '#677988',
  },

  row: {
    flexDirection: 'row',
    gap: 11,
    marginBottom: 17,
  },

  // ========================================================
  // STAT CARD
  // ========================================================

  statCard: {
    flex: 1,
    minHeight: 118,
    borderRadius: 17,
    padding: 14,
    justifyContent: 'space-between',

    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 5,
    },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },

  statCardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  statIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor:
      'rgba(255,255,255,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  statValue: {
    marginTop: 10,
    fontSize: 23,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: -0.3,
  },

  statLabel: {
    marginTop: 2,
    fontSize: 11,
    lineHeight: 15,
    color:
      'rgba(255,255,255,0.78)',
    fontWeight: '500',
  },

  // ========================================================
  // INSIGHTS
  // ========================================================

  insightBox: {
    backgroundColor: '#fff',
    borderRadius: 17,
    padding: 15,
    borderWidth: 1,
    borderColor:
      'rgba(42,82,152,0.08)',

    shadowColor: '#1e3c72',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.06,
    shadowRadius: 9,
    elevation: 2,
  },

  insightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  insightIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor:
      'rgba(42,82,152,0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },

  insightTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#2c3e50',
  },

  insightSubtitle: {
    fontSize: 10,
    color: '#9aa4ad',
    marginTop: 2,
  },

  insightDivider: {
    height: 1,
    backgroundColor:
      'rgba(0,0,0,0.06)',
    marginVertical: 13,
  },

  insightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },

  insightValue: {
    fontSize: 18,
    fontWeight: '800',
    color: '#2a5298',
    textAlign: 'center',
  },

  insightLabel: {
    marginTop: 3,
    fontSize: 10,
    color: '#8e99a3',
    textAlign: 'center',
  },

  insightSeparator: {
    width: 1,
    height: 32,
    backgroundColor:
      'rgba(0,0,0,0.07)',
  },

  // ========================================================
  // FOOTER
  // ========================================================

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 14,
    paddingHorizontal: 3,
  },

  footerText: {
    flex: 1,
    marginLeft: 7,
    fontSize: 10,
    lineHeight: 14,
    color: '#9aa4ad',
  },
});