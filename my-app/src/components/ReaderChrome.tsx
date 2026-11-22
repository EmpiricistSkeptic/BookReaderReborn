import React from 'react';
import {
  Animated,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import type { ThemeConfig } from './TranslationBottomSheet';

/* ------------------------------------------------------------------ */
/*  Constants (heights are unchanged, so pagination stays valid)       */
/* ------------------------------------------------------------------ */

export const HEADER_HEIGHT = 85;
export const FOOTER_HEIGHT = 120;

const MIN_FONT_SIZE = 12;
const MAX_FONT_SIZE = 28;

const SERIF = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Times New Roman", serif',
});

type ReaderThemeName = 'light' | 'sepia' | 'dark' | 'black';
type TranslationService = 'microsoft' | 'deepl' | 'deepseek';

const SWATCHES: { name: ReaderThemeName; color: string; label: string }[] = [
  { name: 'light', color: '#f5f5f5', label: 'Light theme' },
  { name: 'sepia', color: '#f4ecd8', label: 'Sepia theme' },
  { name: 'dark', color: '#2c3e50', label: 'Dark theme' },
  { name: 'black', color: '#000000', label: 'Black theme' },
];

const SERVICES: TranslationService[] = ['deepseek', 'deepl', 'microsoft'];
const SERVICE_LABELS: Record<TranslationService, string> = {
  deepseek: 'DeepSeek',
  deepl: 'DeepL',
  microsoft: 'Microsoft',
};

const pad = (n: number) => String(n).padStart(2, '0');

/* ------------------------------------------------------------------ */
/*  Header                                                             */
/* ------------------------------------------------------------------ */

interface ReaderHeaderProps {
  theme: ThemeConfig;
  opacity: Animated.Value;
  visible: boolean;
  title?: string;
  chapterOrder: number;
  totalChapters: number;
  onBack: () => void;
  onOpenChapters: () => void;
  onOpenStats: () => void;
}

export const ReaderHeader: React.FC<ReaderHeaderProps> = ({
  theme,
  opacity,
  visible,
  title,
  chapterOrder,
  totalChapters,
  onBack,
  onOpenChapters,
  onOpenStats,
}) => (
  <Animated.View
    pointerEvents={visible ? 'auto' : 'none'}
    style={[styles.header, { backgroundColor: theme.ui_bg, opacity }]}
  >
    <TouchableOpacity
      onPress={onBack}
      style={styles.headerIcon}
      accessibilityLabel="Back"
    >
      <Ionicons name="arrow-back" size={22} color={theme.tint} />
    </TouchableOpacity>

    <View style={styles.headerInfo}>
      <Text style={[styles.headerEyebrow, { color: theme.disabled }]}>
        CHAPTER {pad(chapterOrder)}
        {totalChapters ? `  /  ${pad(totalChapters)}` : ''}
      </Text>
      <Text
        style={[styles.headerTitle, { color: theme.text }]}
        numberOfLines={1}
      >
        {title || 'Loading...'}
      </Text>
    </View>

    <View style={styles.headerActions}>
      <TouchableOpacity
        style={styles.headerIcon}
        onPress={onOpenChapters}
        accessibilityLabel="Chapters"
      >
        <Ionicons name="list-outline" size={22} color={theme.tint} />
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.headerIcon}
        onPress={onOpenStats}
        accessibilityLabel="Reading stats"
      >
        <Ionicons name="ellipsis-vertical" size={20} color={theme.tint} />
      </TouchableOpacity>
    </View>

    {/* Hairline instead of rounded corners */}
    <View
      style={[styles.hairlineBottom, { backgroundColor: theme.disabled }]}
    />
  </Animated.View>
);

/* ------------------------------------------------------------------ */
/*  Footer                                                             */
/* ------------------------------------------------------------------ */

interface ChapterPillProps {
  direction: 'prev' | 'next';
  label: string;
  enabled: boolean;
  onPress: () => void;
  theme: ThemeConfig;
}

const ChapterPill: React.FC<ChapterPillProps> = ({
  direction,
  label,
  enabled,
  onPress,
  theme,
}) => {
  const color = enabled ? theme.tint : theme.disabled;
  const icon = (
    <Ionicons
      name={direction === 'prev' ? 'chevron-back' : 'chevron-forward'}
      size={16}
      color={color}
    />
  );

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!enabled}
      activeOpacity={0.6}
      accessibilityLabel={direction === 'prev' ? 'Previous chapter' : 'Next chapter'}
      style={[
        styles.chapterPill,
        { borderColor: color, opacity: enabled ? 1 : 0.55 },
      ]}
    >
      {direction === 'prev' ? icon : null}
      <Text style={[styles.chapterPillText, { color }]}>{label}</Text>
      {direction === 'next' ? icon : null}
    </TouchableOpacity>
  );
};

interface ReaderFooterProps {
  theme: ThemeConfig;
  themeName: ReaderThemeName;
  opacity: Animated.Value;
  visible: boolean;

  currentPage: number;
  totalPages: number;
  progressPercent: number;

  chapterOrder: number;
  canGoPrev: boolean;
  canGoNext: boolean;
  onPrev: () => void;
  onNext: () => void;

  fontSize: number;
  onFontSizeChange: (size: number) => void;
  onThemeChange: (name: ReaderThemeName) => void;

  translationService: TranslationService;
  onServiceChange: (service: TranslationService) => void;
}

export const ReaderFooter: React.FC<ReaderFooterProps> = ({
  theme,
  themeName,
  opacity,
  visible,
  currentPage,
  totalPages,
  progressPercent,
  chapterOrder,
  canGoPrev,
  canGoNext,
  onPrev,
  onNext,
  fontSize,
  onFontSizeChange,
  onThemeChange,
  translationService,
  onServiceChange,
}) => {
  const canShrink = fontSize > MIN_FONT_SIZE;
  const canGrow = fontSize < MAX_FONT_SIZE;

  const cycleService = () => {
    const next =
      SERVICES[(SERVICES.indexOf(translationService) + 1) % SERVICES.length];
    onServiceChange(next);
  };

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.footer, { backgroundColor: theme.ui_bg, opacity }]}
    >
      {/* Edge-to-edge reading progress */}
      <View style={styles.progressTrack}>
        <View
          style={[
            styles.progressTrackBg,
            { backgroundColor: theme.disabled },
          ]}
        />
        <View
          style={[
            styles.progressFill,
            { width: `${progressPercent}%`, backgroundColor: theme.tint },
          ]}
        />
      </View>

      {/* Row 1: chapter navigation + page counter */}
      <View style={styles.navRow}>
        <ChapterPill
          direction="prev"
          label={canGoPrev ? `Ch. ${pad(chapterOrder - 1)}` : 'Start'}
          enabled={canGoPrev}
          onPress={onPrev}
          theme={theme}
        />

        <View style={styles.pageInfo}>
          <Text style={[styles.pageLabel, { color: theme.disabled }]}>PAGE</Text>
          <Text style={[styles.pageNumbers, { color: theme.text }]}>
            {currentPage}
            <Text style={{ color: theme.disabled }}> / {totalPages}</Text>
          </Text>
        </View>

        <ChapterPill
          direction="next"
          label={canGoNext ? `Ch. ${pad(chapterOrder + 1)}` : 'End'}
          enabled={canGoNext}
          onPress={onNext}
          theme={theme}
        />
      </View>

      {/* Row 2: type size, theme, translator */}
      <View style={styles.controlsRow}>
        {/* Type size */}
        <View style={[styles.fontPill, { borderColor: theme.disabled }]}>
          <TouchableOpacity
            onPress={() => onFontSizeChange(fontSize - 1)}
            disabled={!canShrink}
            style={styles.fontSegment}
            accessibilityLabel="Decrease font size"
          >
            <Text
              style={[
                styles.fontSmall,
                { color: canShrink ? theme.tint : theme.disabled },
              ]}
            >
              A
            </Text>
          </TouchableOpacity>

          <View
            style={[styles.fontDivider, { backgroundColor: theme.disabled }]}
          />

          <TouchableOpacity
            onPress={() => onFontSizeChange(fontSize + 1)}
            disabled={!canGrow}
            style={styles.fontSegment}
            accessibilityLabel="Increase font size"
          >
            <Text
              style={[
                styles.fontLarge,
                { color: canGrow ? theme.tint : theme.disabled },
              ]}
            >
              A
            </Text>
          </TouchableOpacity>
        </View>

        {/* Theme swatches */}
        <View style={styles.swatches}>
          {SWATCHES.map(({ name, color, label }) => {
            const active = themeName === name;
            return (
              <TouchableOpacity
                key={name}
                onPress={() => onThemeChange(name)}
                accessibilityLabel={label}
                style={[
                  styles.swatchRing,
                  { borderColor: active ? theme.tint : 'transparent' },
                ]}
              >
                <View style={[styles.swatch, { backgroundColor: color }]} />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Translator (tap to cycle) */}
        <TouchableOpacity
          onPress={cycleService}
          activeOpacity={0.6}
          accessibilityLabel="Change translation service"
          style={[styles.servicePill, { borderColor: theme.tint }]}
        >
          <Ionicons name="swap-horizontal" size={13} color={theme.tint} />
          <Text style={[styles.serviceText, { color: theme.tint }]}>
            {SERVICE_LABELS[translationService]}
          </Text>
        </TouchableOpacity>
      </View>
    </Animated.View>
  );
};

/* ------------------------------------------------------------------ */
/*  Styles                                                             */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  // Header
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: HEADER_HEIGHT,
    paddingTop: 35,
    paddingHorizontal: 8,
    flexDirection: 'row',
    alignItems: 'center',
    zIndex: 10,
  },
  headerIcon: {
    padding: 10,
  },
  headerInfo: {
    flex: 1,
    marginHorizontal: 4,
  },
  headerEyebrow: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 2,
  },
  headerTitle: {
    fontFamily: SERIF,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '400',
    letterSpacing: -0.2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  hairlineBottom: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: StyleSheet.hairlineWidth,
    opacity: 0.4,
  },

  // Footer
  footer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: FOOTER_HEIGHT,
    paddingTop: 14,
    paddingBottom: 22,
    paddingHorizontal: 20,
    justifyContent: 'space-between',
    zIndex: 10,
  },
  progressTrack: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 2,
  },
  progressTrackBg: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.25,
    },
  progressFill: {
    height: '100%',
  },

  // Row 1
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  chapterPill: {
    minWidth: 84,
    height: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 12,
  },
  chapterPillText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  pageInfo: {
    alignItems: 'center',
  },
  pageLabel: {
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 2,
    marginBottom: 1,
  },
  pageNumbers: {
    fontFamily: SERIF,
    fontSize: 20,
    lineHeight: 24,
    fontWeight: '400',
    letterSpacing: -0.4,
  },

  // Row 2
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  fontPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 32,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    overflow: 'hidden',
  },
  fontSegment: {
    width: 36,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontDivider: {
    width: StyleSheet.hairlineWidth,
    height: 14,
    opacity: 0.6,
  },
  fontSmall: {
    fontFamily: SERIF,
    fontSize: 13,
    fontWeight: '400',
  },
  fontLarge: {
    fontFamily: SERIF,
    fontSize: 19,
    fontWeight: '400',
  },
  swatches: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  swatchRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatch: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(128,128,128,0.45)',
  },
  servicePill: {
    height: 32,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 12,
  },
  serviceText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.6,
  },
});