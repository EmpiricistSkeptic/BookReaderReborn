import React, {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  Animated,
  ViewStyle,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import {
  TouchableOpacity,
} from 'react-native-gesture-handler';

import BottomSheet, {
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';

// ============================================================
// INTERFACES
// ============================================================

export interface ThemeConfig {
  type: string;
  bg: [string, string];
  text: string;
  tint: string;
  disabled: string;
  ui_bg: string;
}

export interface TranslationResult {
  id?: number;
  original_text?: string;
  translated_text?: string;
  alternatives?: string[];
  service?: string;
  error?: string;
  [key: string]: any;
}

export interface WordAnalysis {
  id: number;
  lemma: string;
  ipa: string;
  part_of_speech: string;
  grammar: Record<string, string | number | null>;
  explanation: string;
  synonyms: string[];
  examples: {
    source: string;
    translation: string;
  }[];
  etymology: string | null;
}

export interface ChunkTranslationState {
  isTranslating: boolean;
  text: string | null;
  error: string | null;
}

interface TranslationBottomSheetProps {
  bottomSheetRef: React.RefObject<BottomSheet | null>;
  isTranslating: boolean;
  translationResult: TranslationResult | null;

  wordAnalysis: WordAnalysis | null;
  isLoadingWordAnalysis: boolean;
  wordAnalysisError: string | null;
  onLoadWordAnalysis: () => void;

  theme: ThemeConfig;
  onChange: (index: number) => void;

  onSpeak: (
    text: string,
    identifier: string | number,
    languageCode: string
  ) => void;

  bookLanguage: string;
}

// ============================================================
// COMPONENT
// ============================================================

const TranslationBottomSheet: React.FC<
  TranslationBottomSheetProps
> = ({
  bottomSheetRef,
  isTranslating,
  translationResult,
  wordAnalysis,
  isLoadingWordAnalysis,
  wordAnalysisError,
  onLoadWordAnalysis,
  theme,
  onChange,
  onSpeak,
  bookLanguage,
}) => {
  // ----------------------------------------------------------
  // SNAP POINTS
  // ----------------------------------------------------------

  const snapPoints = useMemo(
    () => ['40%', '70%'],
    []
  );

  // ----------------------------------------------------------
  // CURRENT PAGE
  // ----------------------------------------------------------

  const [currentPage, setCurrentPage] =
    useState<0 | 1>(0);

  // ----------------------------------------------------------
  // TAB TRANSITION
  // ----------------------------------------------------------

  // Только визуальная анимация содержимого.
  // ВАЖНО: она больше НЕ оборачивает BottomSheetScrollView.
  const transition = useRef(
    new Animated.Value(1)
  ).current;

  const animateToPage = (
    page: 0 | 1
  ) => {
    transition.setValue(0);

    setCurrentPage(page);

    Animated.timing(
      transition,
      {
        toValue: 1,
        duration: 220,
        useNativeDriver: true,
      }
    ).start();

    if (page === 1) {
      onLoadWordAnalysis();
    }
  };

  const goToPage = (
    page: 0 | 1
  ) => {
    if (page === currentPage) {
      return;
    }

    animateToPage(page);
  };

  // ----------------------------------------------------------
  // NEW WORD -> RESET TO TRANSLATION
  // ----------------------------------------------------------

  useEffect(() => {
    transition.setValue(1);
    setCurrentPage(0);
  }, [translationResult?.id, transition]);

  // ----------------------------------------------------------
  // TRANSLATION ALTERNATIVES
  // ----------------------------------------------------------

  const hasAlternatives =
    translationResult &&
    !translationResult.error &&
    Array.isArray(
      translationResult.alternatives
    ) &&
    translationResult.alternatives.length >
      0;

  // ----------------------------------------------------------
  // CARD STYLES
  // ----------------------------------------------------------

  const cardStyle: ViewStyle = {
    backgroundColor: theme.bg[0],
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity:
      theme.type === 'dark'
        ? 0.4
        : 0.1,
    shadowRadius: 8,
    elevation: 5,
  };

  const alternativesContainerStyle: ViewStyle = {
    borderColor: theme.disabled,
  };

  // ----------------------------------------------------------
  // ANIMATED CONTENT STYLE
  // ----------------------------------------------------------

  const animatedContentStyle = {
    opacity: transition,
    transform: [
      {
        translateY:
          transition.interpolate({
            inputRange: [0, 1],
            outputRange: [8, 0],
          }),
      },
    ],
  };

  // ==========================================================
  // RENDER
  // ==========================================================

  return (
    <BottomSheet
      ref={bottomSheetRef}
      index={-1}
      snapPoints={snapPoints}
      enableDynamicSizing={false}
      onChange={onChange}
      enablePanDownToClose={true}
      backgroundStyle={{
        backgroundColor: theme.ui_bg,
      }}
      handleIndicatorStyle={{
        backgroundColor: theme.tint,
      }}
    >
      {/* ================================================== */}
      {/* TABS                                               */}
      {/* ================================================== */}

      <View
        style={styles.tabsWrapper}
      >
        <View
          style={[
            styles.tabsContainer,
            {
              backgroundColor:
                `${theme.disabled}26`,
            },
          ]}
        >
          {/* TRANSLATION TAB */}

          <TouchableOpacity
            activeOpacity={0.8}
            style={[
              styles.tabButton,
              currentPage === 0 && [
                styles.tabButtonActive,
                {
                  backgroundColor:
                    theme.bg[0],
                },
              ],
            ]}
            onPress={() =>
              goToPage(0)
            }
          >
            <Text
              style={[
                styles.tabText,
                {
                  color:
                    currentPage === 0
                      ? theme.tint
                      : theme.disabled,

                  fontWeight:
                    currentPage === 0
                      ? '700'
                      : '500',
                },
              ]}
            >
              Translation
            </Text>
          </TouchableOpacity>

          {/* ANALYSIS TAB */}

          <TouchableOpacity
            activeOpacity={0.8}
            style={[
              styles.tabButton,
              currentPage === 1 && [
                styles.tabButtonActive,
                {
                  backgroundColor:
                    theme.bg[0],
                },
              ],
            ]}
            onPress={() =>
              goToPage(1)
            }
          >
            <Text
              style={[
                styles.tabText,
                {
                  color:
                    currentPage === 1
                      ? theme.tint
                      : theme.disabled,

                  fontWeight:
                    currentPage === 1
                      ? '700'
                      : '500',
                },
              ]}
            >
              Analysis
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* ================================================== */}
      {/* ACTIVE CONTENT                                    */}
      {/* ================================================== */}

      {currentPage === 0 ? (
        // ==================================================
        // TRANSLATION
        // ==================================================

        <BottomSheetScrollView
          style={styles.pageScroll}
          contentContainerStyle={
            styles.pageContent
          }
          showsVerticalScrollIndicator={
            false
          }
        >
          <Animated.View
            style={[
              styles.animatedContent,
              animatedContentStyle,
            ]}
          >
            {isTranslating ? (
              <View
                style={
                  styles.centerContent
                }
              >
                <ActivityIndicator
                  size="large"
                  color={theme.tint}
                />
              </View>
            ) : translationResult ? (
              translationResult.error ? (
                <Text
                  style={[
                    styles.errorText,
                    {
                      color:
                        '#e74c3c',
                    },
                  ]}
                >
                  {
                    translationResult.error
                  }
                </Text>
              ) : (
                <>
                  {/* -------------------------------------- */}
                  {/* TRANSLATION CARD                       */}
                  {/* -------------------------------------- */}

                  <View
                    style={[
                      styles.card,
                      cardStyle,
                    ]}
                  >
                    <View
                      style={
                        styles.originalTextContainer
                      }
                    >
                      <Text
                        style={[
                          styles.originalText,
                          {
                            color:
                              theme.tint,
                          },
                        ]}
                      >
                        {
                          translationResult.original_text
                        }
                      </Text>

                      <TouchableOpacity
                        activeOpacity={0.7}
                        style={
                          styles.speakButton
                        }
                        onPress={() =>
                          onSpeak(
                            translationResult.original_text ||
                              '',
                            `word-${translationResult.original_text}`,
                            bookLanguage
                          )
                        }
                      >
                        <Ionicons
                          name="volume-medium-outline"
                          size={28}
                          color={
                            theme.tint
                          }
                        />
                      </TouchableOpacity>
                    </View>

                    <Text
                      style={[
                        styles.translatedText,
                        {
                          color:
                            theme.text,
                        },
                      ]}
                    >
                      {
                        translationResult.translated_text
                      }
                    </Text>
                  </View>

                  {/* -------------------------------------- */}
                  {/* ALTERNATIVES                            */}
                  {/* -------------------------------------- */}

                  {hasAlternatives &&
                    translationResult.alternatives && (
                      <View
                        style={[
                          styles.alternativesContainer,
                          alternativesContainerStyle,
                        ]}
                      >
                        <Text
                          style={[
                            styles.alternativesTitle,
                            {
                              color:
                                theme.disabled,
                            },
                          ]}
                        >
                          OTHER OPTIONS
                        </Text>

                        <Text
                          style={[
                            styles.alternativesText,
                            {
                              color:
                                theme.text,
                            },
                          ]}
                        >
                          {translationResult.alternatives.join(
                            '  •  '
                          )}
                        </Text>
                      </View>
                    )}

                  {/* -------------------------------------- */}
                  {/* META                                   */}
                  {/* -------------------------------------- */}

                  <Text
                    style={[
                      styles.metaText,
                      {
                        color:
                          theme.disabled,
                      },
                    ]}
                  >
                    {`Translated by ${
                      translationResult.service ||
                      'unknown'
                    }`}
                  </Text>
                </>
              )
            ) : null}
          </Animated.View>
        </BottomSheetScrollView>
      ) : (
        // ==================================================
        // WORD ANALYSIS
        // ==================================================

        <BottomSheetScrollView
          style={styles.pageScroll}
          contentContainerStyle={
            styles.pageContent
          }
          showsVerticalScrollIndicator={
            false
          }
        >
          <Animated.View
            style={[
              styles.animatedContent,
              animatedContentStyle,
            ]}
          >
            {isLoadingWordAnalysis ? (
              <View
                style={
                  styles.analysisLoading
                }
              >
                <ActivityIndicator
                  size="large"
                  color={theme.tint}
                />

                <Text
                  style={[
                    styles.loadingText,
                    {
                      color:
                        theme.disabled,
                    },
                  ]}
                >
                  Analyzing word...
                </Text>
              </View>
            ) : wordAnalysisError ? (
              <View
                style={
                  styles.analysisError
                }
              >
                <Text
                  style={[
                    styles.errorText,
                    {
                      color:
                        '#e74c3c',
                    },
                  ]}
                >
                  {
                    wordAnalysisError
                  }
                </Text>

                <TouchableOpacity
                  activeOpacity={0.8}
                  style={[
                    styles.retryButton,
                    {
                      borderColor:
                        theme.tint,
                    },
                  ]}
                  onPress={
                    onLoadWordAnalysis
                  }
                >
                  <Text
                    style={[
                      styles.retryButtonText,
                      {
                        color:
                          theme.tint,
                      },
                    ]}
                  >
                    Retry
                  </Text>
                </TouchableOpacity>
              </View>
            ) : wordAnalysis ? (
              <>
                {/* -------------------------------------- */}
                {/* WORD HEADER                             */}
                {/* -------------------------------------- */}

                <View
                  style={[
                    styles.card,
                    cardStyle,
                  ]}
                >
                  <Text
                    style={[
                      styles.analysisWord,
                      {
                        color:
                          theme.tint,
                      },
                    ]}
                  >
                    {
                      wordAnalysis.lemma
                    }
                  </Text>

                  {wordAnalysis.ipa ? (
                    <Text
                      style={[
                        styles.ipaText,
                        {
                          color:
                            theme.disabled,
                        },
                      ]}
                    >
                      {
                        wordAnalysis.ipa
                      }
                    </Text>
                  ) : null}

                  {wordAnalysis.part_of_speech ? (
                    <Text
                      style={[
                        styles.posText,
                        {
                          color:
                            theme.text,
                        },
                      ]}
                    >
                      {
                        wordAnalysis.part_of_speech
                      }
                    </Text>
                  ) : null}
                </View>

                {/* -------------------------------------- */}
                {/* GRAMMAR                                */}
                {/* -------------------------------------- */}

                {Object.entries(
                  wordAnalysis.grammar
                ).some(
                  ([, value]) =>
                    value !== null &&
                    value !== ''
                ) && (
                  <View
                    style={
                      styles.analysisSection
                    }
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color:
                            theme.tint,
                        },
                      ]}
                    >
                      Grammar
                    </Text>

                    {Object.entries(
                      wordAnalysis.grammar
                    )
                      .filter(
                        ([, value]) =>
                          value !== null &&
                          value !== ''
                      )
                      .map(
                        ([
                          key,
                          value,
                        ]) => (
                          <View
                            key={key}
                            style={
                              styles.grammarRow
                            }
                          >
                            <Text
                              style={[
                                styles.grammarKey,
                                {
                                  color:
                                    theme.disabled,
                                },
                              ]}
                            >
                              {key}
                            </Text>

                            <Text
                              style={[
                                styles.grammarValue,
                                {
                                  color:
                                    theme.text,
                                },
                              ]}
                            >
                              {String(
                                value
                              )}
                            </Text>
                          </View>
                        )
                      )}
                  </View>
                )}

                {/* -------------------------------------- */}
                {/* EXPLANATION                            */}
                {/* -------------------------------------- */}

                {wordAnalysis.explanation ? (
                  <View
                    style={
                      styles.analysisSection
                    }
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color:
                            theme.tint,
                        },
                      ]}
                    >
                      Explanation
                    </Text>

                    <Text
                      style={[
                        styles.explanationText,
                        {
                          color:
                            theme.text,
                        },
                      ]}
                    >
                      {
                        wordAnalysis.explanation
                      }
                    </Text>
                  </View>
                ) : null}

                {/* -------------------------------------- */}
                {/* SYNONYMS                               */}
                {/* -------------------------------------- */}

                {wordAnalysis.synonyms
                  .length > 0 ? (
                  <View
                    style={
                      styles.analysisSection
                    }
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color:
                            theme.tint,
                        },
                      ]}
                    >
                      Synonyms
                    </Text>

                    <Text
                      style={[
                        styles.synonymsText,
                        {
                          color:
                            theme.text,
                        },
                      ]}
                    >
                      {wordAnalysis.synonyms.join(
                        '  •  '
                      )}
                    </Text>
                  </View>
                ) : null}

                {/* -------------------------------------- */}
                {/* EXAMPLES                               */}
                {/* -------------------------------------- */}

                {wordAnalysis.examples
                  .length > 0 ? (
                  <View
                    style={
                      styles.analysisSection
                    }
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color:
                            theme.tint,
                        },
                      ]}
                    >
                      Examples
                    </Text>

                    {wordAnalysis.examples.map(
                      (
                        example,
                        index
                      ) => (
                        <View
                          key={`${example.source}-${index}`}
                          style={[
                            styles.exampleCard,
                            {
                              borderColor:
                                theme.disabled,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.exampleSource,
                              {
                                color:
                                  theme.text,
                              },
                            ]}
                          >
                            {
                              example.source
                            }
                          </Text>

                          <Text
                            style={[
                              styles.exampleTranslation,
                              {
                                color:
                                  theme.disabled,
                              },
                            ]}
                          >
                            {
                              example.translation
                            }
                          </Text>
                        </View>
                      )
                    )}
                  </View>
                ) : null}

                {/* -------------------------------------- */}
                {/* ETYMOLOGY                              */}
                {/* -------------------------------------- */}

                {wordAnalysis.etymology ? (
                  <View
                    style={
                      styles.analysisSection
                    }
                  >
                    <Text
                      style={[
                        styles.sectionTitle,
                        {
                          color:
                            theme.tint,
                        },
                      ]}
                    >
                      Etymology
                    </Text>

                    <Text
                      style={[
                        styles.explanationText,
                        {
                          color:
                            theme.text,
                        },
                      ]}
                    >
                      {
                        wordAnalysis.etymology
                      }
                    </Text>
                  </View>
                ) : null}
              </>
            ) : (
              <Text
                style={[
                  styles.emptyAnalysisText,
                  {
                    color:
                      theme.disabled,
                  },
                ]}
              >
                Tap "Analysis" to load
                word details.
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
  // ----------------------------------------------------------
  // TABS
  // ----------------------------------------------------------

  tabsWrapper: {
    alignItems: 'center',
    paddingTop: 4,
    paddingBottom: 12,
    paddingHorizontal: 20,
  },

  tabsContainer: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 4,
  },

  tabButton: {
    paddingVertical: 8,
    paddingHorizontal: 22,
    borderRadius: 9,
  },

  tabButtonActive: {
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 3,
    elevation: 2,
  },

  tabText: {
    fontSize: 14,
    textAlign: 'center',
  },

  // ----------------------------------------------------------
  // SCROLLABLE CONTENT
  // ----------------------------------------------------------

  pageScroll: {
    flex: 1,
  },

  pageContent: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 6,
    paddingBottom: 40,
  },

  animatedContent: {
    width: '100%',
  },

  centerContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },

  // ----------------------------------------------------------
  // TRANSLATION
  // ----------------------------------------------------------

  errorText: {
    fontSize: 16,
    textAlign: 'center',
    padding: 20,
  },

  card: {
    width: '100%',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },

  originalTextContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor:
      'rgba(0,0,0,0.08)',
    paddingBottom: 15,
    marginBottom: 15,
    width: '100%',
  },

  originalText: {
    fontSize: 24,
    fontWeight: '700',
    marginRight: 15,
  },

  speakButton: {
    padding: 5,
  },

  translatedText: {
    fontSize: 22,
    fontWeight: '600',
    textAlign: 'center',
  },

  alternativesContainer: {
    width: '100%',
    borderWidth: 1.5,
    borderRadius: 16,
    paddingVertical: 15,
    paddingHorizontal: 20,
    alignItems: 'center',
  },

  alternativesTitle: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },

  alternativesText: {
    fontSize: 16,
    textAlign: 'center',
    lineHeight: 24,
  },

  metaText: {
    marginTop: 20,
    textAlign: 'center',
    fontSize: 12,
    fontStyle: 'italic',
  },

  // ----------------------------------------------------------
  // WORD ANALYSIS
  // ----------------------------------------------------------

  analysisLoading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
  },

  loadingText: {
    marginTop: 12,
    fontSize: 14,
  },

  analysisError: {
    alignItems: 'center',
    paddingVertical: 30,
  },

  retryButton: {
    marginTop: 15,
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 10,
  },

  retryButtonText: {
    fontSize: 14,
    fontWeight: '700',
  },

  analysisWord: {
    fontSize: 28,
    fontWeight: '700',
  },

  ipaText: {
    marginTop: 8,
    fontSize: 18,
  },

  posText: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '600',
  },

  analysisSection: {
    width: '100%',
    marginBottom: 22,
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 10,
  },

  grammarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 7,
  },

  grammarKey: {
    fontSize: 14,
    textTransform: 'capitalize',
  },

  grammarValue: {
    fontSize: 14,
    fontWeight: '600',
    maxWidth: '65%',
    textAlign: 'right',
  },

  explanationText: {
    fontSize: 16,
    lineHeight: 24,
  },

  synonymsText: {
    fontSize: 16,
    lineHeight: 24,
  },

  exampleCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },

  exampleSource: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },

  exampleTranslation: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
  },

  emptyAnalysisText: {
    textAlign: 'center',
    paddingVertical: 40,
    fontSize: 15,
  },
});

export default TranslationBottomSheet;