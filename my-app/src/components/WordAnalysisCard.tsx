import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import type {
  ThemeConfig,
  WordAnalysisData,
} from './text-analysis.types';

interface WordAnalysisCardProps {
  data: WordAnalysisData;
  selectedText: string;
  theme: ThemeConfig;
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
    style={[
      styles.rule,
      { backgroundColor: color, opacity },
      style,
    ]}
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

const WordAnalysisCard: React.FC<WordAnalysisCardProps> = ({
  data,
  selectedText,
  theme,
}) => {
  const analyzedForm = selectedText.trim();
  const lemma = data.lemma.trim();

  const hasDistinctLemma =
    analyzedForm.length > 0 &&
    lemma.length > 0 &&
    analyzedForm.toLocaleLowerCase() !== lemma.toLocaleLowerCase();

  const grammarEntries = Object.entries(data.grammar ?? {}).filter(
    ([, value]) => value !== null && value !== '' && value !== undefined
  );

  const synonyms = Array.isArray(data.synonyms) ? data.synonyms : [];
  const examples = Array.isArray(data.examples) ? data.examples : [];

  const displayWord = analyzedForm || data.lemma;

  // Sections are numbered dynamically, so empty ones never leave gaps.
  let sectionIndex = 0;
  const nextIndex = () => ++sectionIndex;

  return (
    <View style={styles.container}>
      {/* ---------------------------- Masthead ---------------------------- */}
      <View style={styles.headerBlock}>
        <View style={styles.eyebrowRow}>
          <Text style={[styles.headerEyebrow, { color: theme.tint }]}>
            WORD ANALYSIS
          </Text>
          <Rule color={theme.disabled} style={styles.eyebrowRule} />
        </View>

        <Text
          style={[
            styles.analysisWord,
            displayWord.length > 20 && styles.longAnalysisWord,
            { color: theme.text },
          ]}
        >
          {displayWord}
        </Text>

        {data.ipa ? (
          <Text style={[styles.ipaText, { color: theme.disabled }]}>
            {data.ipa}
          </Text>
        ) : null}

        {data.part_of_speech || hasDistinctLemma ? (
          <View style={styles.metadataRow}>
            {data.part_of_speech ? (
              <View style={[styles.metadataTag, { borderColor: theme.tint }]}>
                <Text style={[styles.metadataText, { color: theme.tint }]}>
                  {data.part_of_speech}
                </Text>
              </View>
            ) : null}

            {hasDistinctLemma ? (
              <View style={styles.lemmaTag}>
                <Text style={[styles.lemmaLabel, { color: theme.disabled }]}>
                  BASE FORM
                </Text>
                <Text style={[styles.lemmaValue, { color: theme.text }]}>
                  {data.lemma}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}

        {/* Double rule: short heavy accent + long hairline */}
        <View style={styles.mastheadRules}>
          <View style={[styles.heavyRule, { backgroundColor: theme.tint }]} />
          <Rule color={theme.disabled} style={styles.mastheadHairline} />
        </View>
      </View>

      {/* ----------------------------- Grammar ---------------------------- */}
      {grammarEntries.length > 0 ? (
        <Section index={nextIndex()} title="Grammar" theme={theme}>
          <View style={[styles.grammarCard, { backgroundColor: theme.ui_bg }]}>
            {grammarEntries.map(([key, value], index) => (
              <View key={key}>
                <View style={styles.grammarRow}>
                  <Text style={[styles.grammarKey, { color: theme.disabled }]}>
                    {key.replace(/_/g, ' ')}
                  </Text>
                  <Text style={[styles.grammarValue, { color: theme.text }]}>
                    {String(value)}
                  </Text>
                </View>
                {index !== grammarEntries.length - 1 ? (
                  <Rule color={theme.disabled} opacity={0.25} />
                ) : null}
              </View>
            ))}
          </View>
        </Section>
      ) : null}

      {/* --------------------------- Explanation -------------------------- */}
      {data.explanation ? (
        <Section index={nextIndex()} title="Explanation" theme={theme}>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            {data.explanation}
          </Text>
        </Section>
      ) : null}

      {/* ----------------------------- Synonyms --------------------------- */}
      {synonyms.length > 0 ? (
        <Section
          index={nextIndex()}
          title="Synonyms"
          count={synonyms.length}
          theme={theme}
        >
          <View style={styles.synonymsContainer}>
            {synonyms.map((synonym, index) => (
              <View
                key={`${synonym}-${index}`}
                style={[styles.synonymChip, { borderColor: theme.disabled }]}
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
            {examples.map((example, index) => (
              <View
                key={`${example.source}-${index}`}
                style={[
                  styles.exampleItem,
                  index === examples.length - 1 && styles.exampleItemLast,
                ]}
              >
                <View
                  style={[styles.exampleBar, { backgroundColor: theme.tint }]}
                />

                <View style={styles.exampleContent}>
                  <Text style={[styles.exampleNumber, { color: theme.tint }]}>
                    № {String(index + 1).padStart(2, '0')}
                  </Text>

                  <Text style={[styles.exampleSource, { color: theme.text }]}>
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

      {/* ----------------------------- Etymology -------------------------- */}
      {data.etymology ? (
        <Section index={nextIndex()} title="Etymology" theme={theme}>
          <View style={[styles.etymologyCard, { backgroundColor: theme.ui_bg }]}>
            <Text style={[styles.bodyText, styles.etymologyText, { color: theme.text }]}>
              {data.etymology}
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
    marginBottom: 18,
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
  analysisWord: {
    fontFamily: SERIF,
    fontSize: 46,
    lineHeight: 52,
    fontWeight: '400',
    letterSpacing: -1.4,
    flexShrink: 1,
  },
  longAnalysisWord: {
    fontSize: 30,
    lineHeight: 37,
    letterSpacing: -0.6,
  },
  ipaText: {
    fontFamily: SERIF,
    marginTop: 10,
    fontSize: 17,
    lineHeight: 24,
    fontStyle: 'italic',
    fontWeight: '400',
    letterSpacing: 0.3,
  },
  metadataRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 14,
    marginTop: 20,
  },
  metadataTag: {
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderRadius: 100,
    paddingHorizontal: 13,
    paddingVertical: 5,
  },
  metadataText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  lemmaTag: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  lemmaLabel: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  lemmaValue: {
    fontFamily: SERIF,
    fontSize: 16,
    fontStyle: 'italic',
    fontWeight: '400',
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

  // Grammar
  grammarCard: {
    width: '100%',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 6,
  },
  grammarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    paddingVertical: 13,
  },
  grammarKey: {
    fontSize: 10,
    lineHeight: 16,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    flex: 1,
    marginRight: 16,
  },
  grammarValue: {
    fontFamily: SERIF,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '400',
    maxWidth: '58%',
    textAlign: 'right',
    flexShrink: 1,
  },

  // Body text
  bodyText: {
    fontFamily: SERIF,
    fontSize: 16.5,
    lineHeight: 28,
    fontWeight: '400',
    letterSpacing: 0.1,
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

  // Etymology
  etymologyCard: {
    borderRadius: 14,
    paddingHorizontal: 20,
    paddingVertical: 18,
  },
  etymologyText: {
    fontSize: 15,
    lineHeight: 25,
    fontStyle: 'italic',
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

export default WordAnalysisCard;