import React, { useEffect, useMemo, useRef, useState } from 'react';

import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Animated,
  Platform,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { TouchableOpacity } from 'react-native-gesture-handler';

import BottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';

import WordAnalysisCard from './WordAnalysisCard';
import ExpressionAnalysisCard from './ExpressionAnalysisCard';
import SentenceAnalysisCard from './SentenceAnalysisCard';
import type { TextAnalysisResponse, TranslationResult } from './text-analysis.types';

// ============================================================
// SHARED TYPES
// ============================================================

export interface ThemeConfig {
  type: string;
  bg: [string, string];
  text: string;
  tint: string;
  disabled: string;
  ui_bg: string;
}

export type TextAnalysis = TextAnalysisResponse;
export type { TranslationResult };

// ============================================================
// INTERFACES
// ============================================================

export interface ChunkTranslationState {
  isTranslating: boolean;
  text: string | null;
  error: string | null;
}

interface TranslationBottomSheetProps {
  bottomSheetRef: React.RefObject<BottomSheet | null>;
  isTranslating: boolean;
  translationResult: TranslationResult | null;

  textAnalysis: TextAnalysisResponse | null;
  isLoadingAnalysis: boolean;
  analysisError: string | null;
  onLoadAnalysis: () => void;

  theme: ThemeConfig;
  onChange: (index: number) => void;

  onSpeak: (
    text: string,
    identifier: string | number,
    languageCode: string
  ) => void;

  bookLanguage: string;

  onAddToFlashLingo?: () => void;
  isAddingToFlashLingo?: boolean;
  isAddedToFlashLingo?: boolean;
}

// ============================================================
// TYPOGRAPHY + SMALL BUILDING BLOCKS
// ============================================================

const SERIF = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Times New Roman", serif',
});

const ERROR_COLOR = '#e74c3c';

const Rule: React.FC<{ color: string; opacity?: number; style?: object }> = ({
  color,
  opacity = 0.35,
  style,
}) => (
  <View
    style={[styles.rule, { backgroundColor: color, opacity }, style]}
  />
);

const Eyebrow: React.FC<{
  label: string;
  color: string;
  ruleColor: string;
  withRule?: boolean;
}> = ({ label, color, ruleColor, withRule = true }) => (
  <View style={styles.eyebrowRow}>
    <Text style={[styles.eyebrowText, { color }]}>{label}</Text>
    {withRule ? <Rule color={ruleColor} style={styles.eyebrowRule} /> : null}
  </View>
);

const TABS: { page: 0 | 1; label: string }[] = [
  { page: 0, label: 'Translation' },
  { page: 1, label: 'Analysis' },
];

// ============================================================
// COMPONENT
// ============================================================

const TranslationBottomSheet: React.FC<TranslationBottomSheetProps> = ({
  bottomSheetRef,
  isTranslating,
  translationResult,
  textAnalysis,
  isLoadingAnalysis,
  analysisError,
  onLoadAnalysis,
  theme,
  onChange,
  onSpeak,
  bookLanguage,
  onAddToFlashLingo,
  isAddingToFlashLingo = false,
  isAddedToFlashLingo = false,
}) => {
  const snapPoints = useMemo(() => ['40%', '70%'], []);

  const [currentPage, setCurrentPage] = useState<0 | 1>(0);

  // Только визуальная анимация содержимого, BottomSheetScrollView она не оборачивает
  const transition = useRef(new Animated.Value(1)).current;

  const animateToPage = (page: 0 | 1) => {
    setCurrentPage(page);

    if (page === 1) {
      onLoadAnalysis();
    }
  };

  // Анимацию запускаем только после того, как React применил смену вкладки.
  // Иначе нативная анимация стартует раньше, чем сменится содержимое:
  // старая вкладка гаснет, снова проявляется и только потом заменяется новой.
  const isFirstPageEffectRef = useRef(true);
  useEffect(() => {
    if (isFirstPageEffectRef.current) {
      isFirstPageEffectRef.current = false;
      return;
    }

    transition.setValue(0);
    Animated.timing(transition, {
      toValue: 1,
      duration: 220,
      useNativeDriver: true,
    }).start();
  }, [currentPage, transition]);

  const goToPage = (page: 0 | 1) => {
    if (page === currentPage) return;
    animateToPage(page);
  };

  // Новый результат: возвращаемся на вкладку перевода
  useEffect(() => {
    transition.setValue(1);
    setCurrentPage(0);
  }, [translationResult?.id, transition]);

  const alternatives = translationResult?.alternatives;
  const hasAlternatives =
    !translationResult?.error &&
    Array.isArray(alternatives) &&
    alternatives.length > 0;

  const originalText = translationResult?.original_text ?? '';
  const isPhrase =
    translationResult?.selection_form === 'multi_token' ||
    translationResult?.selection_form === 'unknown';

  const animatedContentStyle = {
    opacity: transition,
    transform: [
      {
        translateY: transition.interpolate({
          inputRange: [0, 1],
          outputRange: [8, 0],
        }),
      },
    ],
  };

  const speakOriginal = () =>
    onSpeak(
      translationResult?.original_text || '',
      `word-${translationResult?.original_text}`,
      bookLanguage
    );

  return (
    <BottomSheet
      ref={bottomSheetRef}
      index={-1}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      onChange={onChange}
      enablePanDownToClose={true}
      backgroundStyle={[styles.sheetBackground, { backgroundColor: theme.ui_bg }]}
      handleIndicatorStyle={{ backgroundColor: theme.tint, width: 36, height: 3 }}
    >
      {/* ============================ TABS ============================ */}
      <View style={styles.tabsWrapper}>
        <View style={styles.tabsRow}>
          {TABS.map(({ page, label }) => {
            const active = currentPage === page;

            return (
              <TouchableOpacity
                key={page}
                activeOpacity={0.7}
                containerStyle={styles.tabContainer}
                style={styles.tab}
                onPress={() => goToPage(page)}
              >
                <Text
                  style={[
                    styles.tabText,
                    { color: active ? theme.tint : theme.disabled },
                  ]}
                >
                  {label}
                </Text>
                <View
                  style={[
                    styles.tabIndicator,
                    { backgroundColor: active ? theme.tint : 'transparent' },
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>
        <Rule color={theme.disabled} />
      </View>

      {currentPage === 0 ? (
        // ====================== TRANSLATION ======================
        <BottomSheetScrollView
          style={styles.pageScroll}
          contentContainerStyle={styles.pageContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.animatedContent, animatedContentStyle]}>
            {isTranslating ? (
              <View style={styles.centerContent}>
                <ActivityIndicator size="large" color={theme.tint} />
                <Text style={[styles.loadingText, { color: theme.disabled }]}>
                  Translating…
                </Text>
              </View>
            ) : translationResult ? (
              translationResult.error ? (
                <Text style={[styles.errorText, { color: ERROR_COLOR }]}>
                  {translationResult.error}
                </Text>
              ) : (
                <>
                  {/* Original */}
                  <Eyebrow
                    label="ORIGINAL"
                    color={theme.tint}
                    ruleColor={theme.disabled}
                  />

                  <View style={styles.originalRow}>
                    <Text
                      style={[
                        styles.originalText,
                        isPhrase
                          ? styles.originalPhrase
                          : originalText.length > 16
                            ? styles.originalWordLong
                            : originalText.length > 11 && styles.originalWordMedium,
                        { color: theme.text },
                      ]}
                      // Одно слово не переносим по буквам: при нехватке ширины уменьшаем шрифт
                      numberOfLines={isPhrase ? undefined : 1}
                      adjustsFontSizeToFit={!isPhrase}
                      minimumFontScale={0.5}
                    >
                      {translationResult.original_text}
                    </Text>

                    <TouchableOpacity
                      activeOpacity={0.6}
                      style={[styles.speakButton, { borderColor: theme.tint }]}
                      onPress={speakOriginal}
                    >
                      <Ionicons
                        name="volume-medium-outline"
                        size={20}
                        color={theme.tint}
                      />
                    </TouchableOpacity>
                  </View>

                  {/* Double rule */}
                  <View style={styles.doubleRule}>
                    <View
                      style={[styles.heavyRule, { backgroundColor: theme.tint }]}
                    />
                    <Rule color={theme.disabled} style={styles.flexRule} />
                  </View>

                  {/* Translation */}
                  <Eyebrow
                    label="TRANSLATION"
                    color={theme.disabled}
                    ruleColor={theme.disabled}
                    withRule={false}
                  />

                  <Text
                    style={[
                      styles.translatedText,
                      isPhrase && styles.translatedPhrase,
                      { color: theme.text },
                    ]}
                  >
                    {translationResult.translated_text}
                  </Text>

                  {/* Alternatives */}
                  {hasAlternatives && alternatives ? (
                    <View style={styles.alternativesBlock}>
                      <Eyebrow
                        label="OTHER OPTIONS"
                        color={theme.disabled}
                        ruleColor={theme.disabled}
                      />

                      <View style={styles.alternativesWrap}>
                        {alternatives.map((alt, index) => (
                          <View
                            key={`${alt}-${index}`}
                            style={[
                              styles.alternativeChip,
                              { borderColor: theme.disabled },
                            ]}
                          >
                            <Text
                              style={[
                                styles.alternativeText,
                                { color: theme.text },
                              ]}
                            >
                              {alt}
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : null}

                  {/* Add to FlashLingo */}
                  {originalText.trim().length > 0 &&
                  onAddToFlashLingo ? (
                    <TouchableOpacity
                      activeOpacity={0.75}
                      disabled={isAddingToFlashLingo || isAddedToFlashLingo}
                      style={[
                        styles.flashLingoButton,
                        { borderColor: theme.tint },
                        (isAddingToFlashLingo || isAddedToFlashLingo) &&
                          styles.flashLingoButtonDisabled,
                      ]}
                      onPress={onAddToFlashLingo}
                    >
                      {isAddingToFlashLingo ? (
                        <ActivityIndicator size="small" color={theme.tint} />
                      ) : (
                        <Ionicons
                          name={
                            isAddedToFlashLingo
                              ? 'checkmark-circle-outline'
                              : 'flash-outline'
                          }
                          size={16}
                          color={theme.tint}
                        />
                      )}
                      <Text
                        style={[
                          styles.flashLingoButtonText,
                          { color: theme.tint },
                        ]}
                      >
                        {isAddingToFlashLingo
                          ? 'Adding to FlashLingo…'
                          : isAddedToFlashLingo
                            ? 'Added to FlashLingo'
                            : 'Add to FlashLingo'}
                      </Text>
                    </TouchableOpacity>
                  ) : null}

                  {/* Colophon */}
                  <View style={styles.colophon}>
                    <Rule color={theme.disabled} style={styles.flexRule} />
                    <Text style={[styles.metaText, { color: theme.disabled }]}>
                      {`Translated by ${translationResult.service || 'unknown'}`}
                    </Text>
                    <Rule color={theme.disabled} style={styles.flexRule} />
                  </View>
                </>
              )
            ) : null}
          </Animated.View>
        </BottomSheetScrollView>
      ) : (
        // ====================== TEXT ANALYSIS ======================
        <BottomSheetScrollView
          style={styles.pageScroll}
          contentContainerStyle={styles.pageContent}
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.animatedContent, animatedContentStyle]}>
            {isLoadingAnalysis ? (
              <View style={styles.centerContent}>
                <ActivityIndicator size="large" color={theme.tint} />
                <Text style={[styles.loadingText, { color: theme.disabled }]}>
                  Analyzing text…
                </Text>
              </View>
            ) : analysisError ? (
              <View style={styles.analysisError}>
                <Text style={[styles.errorText, { color: ERROR_COLOR }]}>
                  {analysisError}
                </Text>

                <TouchableOpacity
                  activeOpacity={0.7}
                  style={[styles.retryButton, { borderColor: theme.tint }]}
                  onPress={onLoadAnalysis}
                >
                  <Text style={[styles.retryButtonText, { color: theme.tint }]}>
                    RETRY
                  </Text>
                </TouchableOpacity>
              </View>
            ) : textAnalysis?.kind === 'word' ? (
              <WordAnalysisCard
                data={textAnalysis.data}
                selectedText={originalText}
                theme={theme}
              />
            ) : textAnalysis?.kind === 'expression' ? (
              <ExpressionAnalysisCard data={textAnalysis.data} theme={theme} />
            ) : textAnalysis?.kind === 'sentence' ? (
              <SentenceAnalysisCard
                data={textAnalysis.data}
                selectedText={originalText}
                theme={theme}
              />
            ) : (
              <Text
                style={[styles.emptyAnalysisText, { color: theme.disabled }]}
              >
                Tap “Analysis” to load text details.
              </Text>
            )}
          </Animated.View>
        </BottomSheetScrollView>
      )}
    </BottomSheet>
  );
};

// ============================================================
// STYLES
// ============================================================

const styles = StyleSheet.create({
  rule: {
    height: StyleSheet.hairlineWidth,
  },
  flexRule: {
    flex: 1,
  },

  // SHEET
  sheetBackground: {
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
  },

  // TABS
  tabsWrapper: {
    width: '100%',
    alignSelf: 'stretch',
    paddingTop: 2,
    paddingHorizontal: 24,
  },
  tabsRow: {
    width: '100%',
    flexDirection: 'row',
  },
  tabContainer: {
    flex: 1,
  },
  tab: {
    width: '100%',
    alignItems: 'center',
    paddingTop: 10,
  },
  tabText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    paddingBottom: 10,
  },
  tabIndicator: {
    height: 2,
    borderRadius: 2,
    width: '100%',
  },

  // SCROLLABLE CONTENT
  pageScroll: {
    flex: 1,
  },
  pageContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 22,
    paddingBottom: 48,
  },
  animatedContent: {
    width: '100%',
  },
  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
  },
  loadingText: {
    marginTop: 14,
    fontFamily: SERIF,
    fontSize: 15,
    fontStyle: 'italic',
  },
  errorText: {
    fontFamily: SERIF,
    fontSize: 16,
    lineHeight: 24,
    fontStyle: 'italic',
    textAlign: 'center',
    padding: 20,
  },

  // EYEBROW
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  eyebrowText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.4,
  },
  eyebrowRule: {
    flex: 1,
    marginLeft: 12,
  },

  // TRANSLATION
  originalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  originalText: {
    flex: 1,
    fontFamily: SERIF,
    fontSize: 38,
    lineHeight: 45,
    fontWeight: '400',
    letterSpacing: -1.1,
    marginRight: 16,
  },
  originalWordMedium: {
    fontSize: 32,
    lineHeight: 39,
    letterSpacing: -0.8,
  },
  originalWordLong: {
    fontSize: 28,
    lineHeight: 35,
    letterSpacing: -0.6,
  },
  originalPhrase: {
    fontSize: 22,
    lineHeight: 32,
    fontStyle: 'italic',
    letterSpacing: -0.3,
  },
  speakButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth * 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doubleRule: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 22,
  },
  heavyRule: {
    width: 36,
    height: 3,
    borderRadius: 2,
  },
  translatedText: {
    marginTop: 12,
    fontFamily: SERIF,
    fontSize: 28,
    lineHeight: 36,
    fontWeight: '400',
    letterSpacing: -0.5,
  },
  translatedPhrase: {
    fontSize: 23,
    lineHeight: 33,
    letterSpacing: -0.3,
  },

  // ALTERNATIVES
  alternativesBlock: {
    marginTop: 34,
  },
  alternativesWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 14,
  },
  alternativeChip: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  alternativeText: {
    fontFamily: SERIF,
    fontSize: 15,
    lineHeight: 20,
    fontStyle: 'italic',
  },

  // FLASHLINGO ACTION
  flashLingoButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: 24,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 100,
    borderWidth: StyleSheet.hairlineWidth * 2,
    gap: 7,
  },
  flashLingoButtonDisabled: {
    opacity: 0.6,
  },
  flashLingoButtonText: {
    fontFamily: SERIF,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.2,
  },

  // COLOPHON
  colophon: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 36,
  },
  metaText: {
    marginHorizontal: 14,
    fontFamily: SERIF,
    fontSize: 12,
    fontStyle: 'italic',
    letterSpacing: 0.3,
  },

  // ANALYSIS STATES
  analysisError: {
    alignItems: 'center',
    paddingVertical: 30,
  },
  retryButton: {
    marginTop: 12,
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 24,
    paddingVertical: 10,
  },
  retryButtonText: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 2,
  },
  emptyAnalysisText: {
    textAlign: 'center',
    paddingVertical: 40,
    fontFamily: SERIF,
    fontSize: 15,
    fontStyle: 'italic',
  },
});

export default TranslationBottomSheet;