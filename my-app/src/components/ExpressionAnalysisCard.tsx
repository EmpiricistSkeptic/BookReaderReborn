import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import type {
  ExpressionAnalysisData,
  ThemeConfig,
} from './text-analysis.types';

interface ExpressionAnalysisCardProps {
  data: ExpressionAnalysisData;
  theme: ThemeConfig;
}

interface ExampleItem {
  source: string;
  translation: string;
}

/* ------------------------------------------------------------------ */
/*  Typography: system serif for the editorial voice, sans for labels  */
/* ------------------------------------------------------------------ */

const SERIF = Platform.select({
  ios: 'Georgia',
  android: 'serif',
  default: 'Georgia, "Times New Roman", serif',
});

/* ------------------------------------------------------------------ */
/*  Small building blocks                                              */
/* ------------------------------------------------------------------ */

const Rule: React.FC<{ color: string; opacity?: number; style?: object }> = ({
  color,
  opacity = 0.35,
  style,
}) => (
  <View
    style={[styles.rule, { backgroundColor: color, opacity }, style]}
  />
);

interface SectionProps {
  index: number;
  title: string;
  count?: number;
  theme: ThemeConfig;
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({
  index,
  title,
  count,
  theme,
  children,
}) => (
  <View style={styles.section}>
    <View style={styles.sectionHeader}>
      <Text style={[styles.sectionIndex, { color: theme.tint }]}>
        {String(index).padStart(2, '0')}
      </Text>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
      <Rule color={theme.disabled} style={styles.sectionRule} />
      {typeof count === 'number' ? (
        <Text style={[styles.sectionCount, { color: theme.disabled }]}>
          {count}
        </Text>
      ) : null}
    </View>
    {children}
  </View>
);

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const ExpressionAnalysisCard: React.FC<ExpressionAnalysisCardProps> = ({
  data,
  theme,
}) => {
  const isFreeCombination = data.expression_type === 'free_combination';

  const synonyms =
    'synonyms' in data && Array.isArray(data.synonyms)
      ? data.synonyms
      : [];

  const examples =
    'examples' in data && Array.isArray(data.examples)
      ? data.examples
      : [];

  // Sections are numbered dynamically, so empty ones never leave gaps.
  let sectionIndex = 0;
  const nextIndex = () => ++sectionIndex;

  return (
    <View style={styles.container}>
      {/* ---------------------------- Masthead ---------------------------- */}
      <View style={styles.headerBlock}>
        <View style={styles.eyebrowRow}>
          <Text style={[styles.headerEyebrow, { color: theme.tint }]}>
            EXPRESSION ANALYSIS
          </Text>
          <Rule color={theme.disabled} style={styles.eyebrowRule} />
        </View>

        <Text style={[styles.formLabel, { color: theme.disabled }]}>
          {isFreeCombination ? 'WORD COMBINATION' : 'EXPRESSION TYPE'}
        </Text>

        <Text style={[styles.analysisWord, { color: theme.text }]}>
          {data.expression_type.replace(/_/g, ' ')}
        </Text>

        {'style' in data && data.style ? (
          <View style={styles.badgeRow}>
            <View style={[styles.styleBadge, { borderColor: theme.tint }]}>
              <Text style={[styles.styleText, { color: theme.tint }]}>
                {data.style}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.mastheadRules}>
          <View style={[styles.heavyRule, { backgroundColor: theme.tint }]} />
          <Rule color={theme.disabled} style={styles.mastheadHairline} />
        </View>
      </View>

      {isFreeCombination ? (
        /* ------------------------ Free combination ------------------------ */
        <Section index={nextIndex()} title="Analysis" theme={theme}>
          <View style={[styles.notesCard, { backgroundColor: theme.ui_bg }]}>
            <Text style={[styles.notesText, { color: theme.text }]}>
              This is a regular word combination, not a fixed expression or
              idiom.
            </Text>
          </View>
        </Section>
      ) : (
        <>
          {/* ----------------------------- Meaning ---------------------------- */}
          {'meaning' in data && data.meaning ? (
            <Section index={nextIndex()} title="Meaning" theme={theme}>
              <Text style={[styles.bodyText, { color: theme.text }]}>
                {data.meaning}
              </Text>
            </Section>
          ) : null}

          {/* ------------------------ Literal translation --------------------- */}
          {'literal_translation' in data && data.literal_translation ? (
            <Section
              index={nextIndex()}
              title="Literal translation"
              theme={theme}
            >
              <View style={styles.literalWrap}>
                <Text style={[styles.literalMark, { color: theme.tint }]}>
                  “
                </Text>
                <Text style={[styles.literalText, { color: theme.text }]}>
                  {data.literal_translation}
                </Text>
              </View>
            </Section>
          ) : null}

          {/* ------------------------ Similar expressions --------------------- */}
          {synonyms.length > 0 ? (
            <Section
              index={nextIndex()}
              title="Similar expressions"
              count={synonyms.length}
              theme={theme}
            >
              <View style={styles.synonymsContainer}>
                {synonyms.map((synonym, index) => (
                  <View
                    key={`${synonym}-${index}`}
                    style={[
                      styles.synonymChip,
                      { borderColor: theme.disabled },
                    ]}
                  >
                    <Text style={[styles.synonymText, { color: theme.text }]}>
                      {synonym}
                    </Text>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          {/* ----------------------------- Examples --------------------------- */}
          {examples.length > 0 ? (
            <Section
              index={nextIndex()}
              title="Examples"
              count={examples.length}
              theme={theme}
            >
              <View style={styles.examplesList}>
                {examples.map((example: ExampleItem, index: number) => (
                  <View
                    key={`${example.source}-${index}`}
                    style={[
                      styles.exampleItem,
                      index === examples.length - 1 && styles.exampleItemLast,
                    ]}
                  >
                    <View
                      style={[
                        styles.exampleBar,
                        { backgroundColor: theme.tint },
                      ]}
                    />

                    <View style={styles.exampleContent}>
                      <Text
                        style={[styles.exampleNumber, { color: theme.tint }]}
                      >
                        № {String(index + 1).padStart(2, '0')}
                      </Text>

                      <Text
                        style={[styles.exampleSource, { color: theme.text }]}
                      >
                        {example.source}
                      </Text>

                      <View style={styles.translationBlock}>
                        <Text
                          style={[
                            styles.translationLabel,
                            { color: theme.disabled },
                          ]}
                        >
                          TRANSLATION
                        </Text>
                        <Text
                          style={[
                            styles.exampleTranslation,
                            { color: theme.text },
                          ]}
                        >
                          {example.translation}
                        </Text>
                      </View>
                    </View>
                  </View>
                ))}
              </View>
            </Section>
          ) : null}

          {/* ------------------------------ Notes ----------------------------- */}
          {'notes' in data && data.notes ? (
            <Section index={nextIndex()} title="Notes" theme={theme}>
              <View
                style={[styles.notesCard, { backgroundColor: theme.ui_bg }]}
              >
                <Text style={[styles.notesText, { color: theme.text }]}>
                  {data.notes}
                </Text>
              </View>
            </Section>
          ) : null}
        </>
      )}

      {/* Colophon */}
      <View style={styles.colophon}>
        <Rule color={theme.disabled} style={styles.colophonRule} />
        <Text style={[styles.colophonMark, { color: theme.tint }]}>◆</Text>
        <Rule color={theme.disabled} style={styles.colophonRule} />
      </View>
    </View>
  );
};

/* ------------------------------------------------------------------ */
/*  Styles                                                             */
/* ------------------------------------------------------------------ */

const styles = StyleSheet.create({
  container: {
    width: '100%',
    paddingBottom: 20,
  },

  rule: {
    height: StyleSheet.hairlineWidth,
  },

  // Masthead
  headerBlock: {
    width: '100%',
    paddingTop: 6,
    paddingBottom: 8,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },
  headerEyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2.4,
  },
  eyebrowRule: {
    flex: 1,
    marginLeft: 12,
  },
  formLabel: {
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 8,
  },
  analysisWord: {
    fontFamily: SERIF,
    fontSize: 38,
    lineHeight: 45,
    fontWeight: '400',
    letterSpacing: -1,
    textTransform: 'capitalize',
    flexShrink: 1,
  },
  badgeRow: {
    flexDirection: 'row',
    marginTop: 18,
  },
  styleBadge: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 13,
    paddingVertical: 5,
  },
  styleText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  mastheadRules: {
    marginTop: 26,
    flexDirection: 'row',
    alignItems: 'center',
  },
  heavyRule: {
    width: 36,
    height: 3,
    borderRadius: 2,
  },
  mastheadHairline: {
    flex: 1,
  },

  // Sections
  section: {
    width: '100%',
    marginTop: 34,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionIndex: {
    fontFamily: SERIF,
    fontSize: 13,
    fontStyle: 'italic',
    fontWeight: '400',
    marginRight: 10,
    letterSpacing: 0.4,
  },
  sectionTitle: {
    fontFamily: SERIF,
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '400',
    letterSpacing: -0.4,
  },
  sectionRule: {
    flex: 1,
    marginLeft: 14,
  },
  sectionCount: {
    fontSize: 11,
    fontWeight: '600',
    marginLeft: 12,
    letterSpacing: 1,
  },

  // Body text
  bodyText: {
    fontFamily: SERIF,
    fontSize: 16.5,
    lineHeight: 28,
    fontWeight: '400',
    letterSpacing: 0.1,
  },

  // Literal translation (pull quote)
  literalWrap: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  literalMark: {
    fontFamily: SERIF,
    fontSize: 44,
    lineHeight: 50,
    marginRight: 8,
    fontWeight: '400',
  },
  literalText: {
    flex: 1,
    fontFamily: SERIF,
    fontSize: 20,
    lineHeight: 30,
    fontStyle: 'italic',
    fontWeight: '400',
    letterSpacing: -0.2,
    paddingTop: 6,
  },

  // Synonyms
  synonymsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  synonymChip: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 15,
    paddingVertical: 8,
  },
  synonymText: {
    fontFamily: SERIF,
    fontSize: 15,
    lineHeight: 20,
    fontStyle: 'italic',
    fontWeight: '400',
  },

  // Examples
  examplesList: {
    width: '100%',
  },
  exampleItem: {
    width: '100%',
    flexDirection: 'row',
    marginBottom: 26,
  },
  exampleItemLast: {
    marginBottom: 0,
  },
  exampleBar: {
    width: 2,
    borderRadius: 2,
    marginRight: 16,
  },
  exampleContent: {
    flex: 1,
  },
  exampleNumber: {
    fontFamily: SERIF,
    fontSize: 12,
    fontStyle: 'italic',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  exampleSource: {
    fontFamily: SERIF,
    fontSize: 19,
    lineHeight: 29,
    fontWeight: '400',
    letterSpacing: -0.15,
  },
  translationBlock: {
    marginTop: 14,
  },
  translationLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.8,
    marginBottom: 6,
  },
  exampleTranslation: {
    fontSize: 14.5,
    lineHeight: 22,
    fontWeight: '400',
    opacity: 0.72,
  },

  // Notes
  notesCard: {
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  notesText: {
    fontFamily: SERIF,
    fontSize: 15,
    lineHeight: 25,
    fontStyle: 'italic',
    fontWeight: '400',
  },

  // Colophon
  colophon: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 40,
  },
  colophonRule: {
    flex: 1,
  },
  colophonMark: {
    fontSize: 9,
    marginHorizontal: 14,
  },
});

export default ExpressionAnalysisCard;