import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import type {
  SentenceAnalysisData,
  ThemeConfig,
} from './text-analysis.types';

interface SentenceAnalysisCardProps {
  data: SentenceAnalysisData;
  theme: ThemeConfig;
  selectedText?: string;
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

const Tag: React.FC<{ label: string; theme: ThemeConfig }> = ({
  label,
  theme,
}) => (
  <View style={[styles.tag, { borderColor: theme.tint }]}>
    <Text style={[styles.tagText, { color: theme.tint }]}>{label}</Text>
  </View>
);

/* ------------------------------------------------------------------ */
/*  Component                                                          */
/* ------------------------------------------------------------------ */

const SentenceAnalysisCard: React.FC<SentenceAnalysisCardProps> = ({
  data,
  theme,
  selectedText,
}) => {
  const breakdown = Array.isArray(data.breakdown) ? data.breakdown : [];
  const keyExpressions = Array.isArray(data.key_expressions)
    ? data.key_expressions
    : [];
  const grammarPoints = Array.isArray(data.grammar_points)
    ? data.grammar_points
    : [];

  // Sections are numbered dynamically, so empty ones never leave gaps.
  let sectionIndex = 0;
  const nextIndex = () => ++sectionIndex;

  return (
    <View style={styles.container}>
      {/* ---------------------------- Masthead ---------------------------- */}
      {selectedText ? (
        <View style={styles.headerBlock}>
          <View style={styles.eyebrowRow}>
            <Text style={[styles.headerEyebrow, { color: theme.tint }]}>
              SENTENCE ANALYSIS
            </Text>
            <Rule color={theme.disabled} style={styles.eyebrowRule} />
          </View>

          <Text style={[styles.quoteMark, { color: theme.tint }]}>“</Text>
          <Text style={[styles.selectedText, { color: theme.text }]}>
            {selectedText}
          </Text>

          <View style={styles.mastheadRules}>
            <View style={[styles.heavyRule, { backgroundColor: theme.tint }]} />
            <Rule color={theme.disabled} style={styles.mastheadHairline} />
          </View>
        </View>
      ) : null}

      {/* ---------------------------- Structure --------------------------- */}
      {data.structure ? (
        <Section index={nextIndex()} title="Structure" theme={theme}>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            {data.structure}
          </Text>
        </Section>
      ) : null}

      {/* ---------------------------- Breakdown --------------------------- */}
      {breakdown.length > 0 ? (
        <Section
          index={nextIndex()}
          title="Breakdown"
          count={breakdown.length}
          theme={theme}
        >
          <View style={styles.list}>
            {breakdown.map((item, index) => (
              <View key={`${item.text}-${index}`}>
                <View style={styles.entry}>
                  <Text style={[styles.entryNumber, { color: theme.tint }]}>
                    {String(index + 1).padStart(2, '0')}
                  </Text>

                  <View style={styles.entryContent}>
                    <Text style={[styles.breakdownText, { color: theme.text }]}>
                      {item.text}
                    </Text>

                    {item.role ? (
                      <View style={styles.tagWrap}>
                        <Tag label={item.role} theme={theme} />
                      </View>
                    ) : null}

                    {item.note ? (
                      <Text style={[styles.noteText, { color: theme.disabled }]}>
                        {item.note}
                      </Text>
                    ) : null}
                  </View>
                </View>

                {index !== breakdown.length - 1 ? (
                  <Rule color={theme.disabled} opacity={0.25} />
                ) : null}
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {/* ------------------------- Key expressions ------------------------ */}
      {keyExpressions.length > 0 ? (
        <Section
          index={nextIndex()}
          title="Key expressions"
          count={keyExpressions.length}
          theme={theme}
        >
          <View style={styles.list}>
            {keyExpressions.map((item, index) => (
              <View
                key={`${item.text}-${index}`}
                style={[
                  styles.expressionItem,
                  index === keyExpressions.length - 1 && styles.lastItem,
                ]}
              >
                <View
                  style={[styles.expressionBar, { backgroundColor: theme.tint }]}
                />

                <View style={styles.entryContent}>
                  <Text style={[styles.expressionText, { color: theme.text }]}>
                    {item.text}
                  </Text>

                  {item.expression_type ? (
                    <View style={styles.tagWrap}>
                      <Tag
                        label={item.expression_type.replace(/_/g, ' ')}
                        theme={theme}
                      />
                    </View>
                  ) : null}

                  <Text style={[styles.meaningText, { color: theme.text }]}>
                    {item.meaning}
                  </Text>
                </View>
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {/* -------------------------- Grammar points ------------------------ */}
      {grammarPoints.length > 0 ? (
        <Section
          index={nextIndex()}
          title="Grammar points"
          count={grammarPoints.length}
          theme={theme}
        >
          <View style={styles.list}>
            {grammarPoints.map((item, index) => (
              <View key={`${item.title}-${index}`}>
                <View style={styles.entry}>
                  <Text style={[styles.entryNumber, { color: theme.tint }]}>
                    {String(index + 1).padStart(2, '0')}
                  </Text>

                  <View style={styles.entryContent}>
                    <Text style={[styles.grammarTitle, { color: theme.text }]}>
                      {item.title}
                    </Text>
                    <Text
                      style={[styles.grammarExplanation, { color: theme.text }]}
                    >
                      {item.explanation}
                    </Text>
                  </View>
                </View>

                {index !== grammarPoints.length - 1 ? (
                  <Rule color={theme.disabled} opacity={0.25} />
                ) : null}
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {/* ------------------------ Translation notes ----------------------- */}
      {data.translation_notes ? (
        <Section index={nextIndex()} title="Translation notes" theme={theme}>
          <View style={[styles.notesCard, { backgroundColor: theme.ui_bg }]}>
            <Text style={[styles.notesText, { color: theme.text }]}>
              {data.translation_notes}
            </Text>
          </View>
        </Section>
      ) : null}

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
    marginBottom: 6,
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
  quoteMark: {
    fontFamily: SERIF,
    fontSize: 64,
    lineHeight: 64,
    height: 38,
    fontWeight: '400',
  },
  selectedText: {
    fontFamily: SERIF,
    fontSize: 25,
    lineHeight: 36,
    fontStyle: 'italic',
    fontWeight: '400',
    letterSpacing: -0.35,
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

  // Shared
  bodyText: {
    fontFamily: SERIF,
    fontSize: 16.5,
    lineHeight: 28,
    fontWeight: '400',
    letterSpacing: 0.1,
  },
  list: {
    width: '100%',
  },
  entry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 16,
  },
  entryNumber: {
    fontFamily: SERIF,
    fontSize: 13,
    lineHeight: 26,
    fontStyle: 'italic',
    width: 30,
    letterSpacing: 0.4,
  },
  entryContent: {
    flex: 1,
  },
  tagWrap: {
    flexDirection: 'row',
    marginTop: 9,
  },
  tag: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  tagText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.3,
    textTransform: 'uppercase',
  },
  lastItem: {
    marginBottom: 0,
  },

  // Breakdown
  breakdownText: {
    fontFamily: SERIF,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  noteText: {
    marginTop: 10,
    fontSize: 13.5,
    lineHeight: 21,
    fontWeight: '400',
  },

  // Key expressions
  expressionItem: {
    width: '100%',
    flexDirection: 'row',
    marginBottom: 28,
  },
  expressionBar: {
    width: 2,
    borderRadius: 2,
    marginRight: 16,
  },
  expressionText: {
    fontFamily: SERIF,
    fontSize: 20,
    lineHeight: 28,
    fontStyle: 'italic',
    fontWeight: '400',
    letterSpacing: -0.25,
  },
  meaningText: {
    marginTop: 12,
    fontSize: 14.5,
    lineHeight: 22,
    fontWeight: '400',
    opacity: 0.74,
  },

  // Grammar points
  grammarTitle: {
    fontFamily: SERIF,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '400',
    letterSpacing: -0.1,
  },
  grammarExplanation: {
    marginTop: 7,
    fontSize: 14.5,
    lineHeight: 23,
    fontWeight: '400',
    opacity: 0.74,
  },

  // Translation notes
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

export default SentenceAnalysisCard;