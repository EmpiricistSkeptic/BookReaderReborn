import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type {
  ThemeConfig,
  WordAnalysisData,
} from './text-analysis.types';

interface WordAnalysisCardProps {
  data: WordAnalysisData;
  selectedText: string;
  theme: ThemeConfig;
}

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

  return (
    <View style={styles.container}>
      <View style={[styles.headerCard, { backgroundColor: theme.bg[0] }]}>
        {analyzedForm ? (
          <Text style={[styles.formLabel, { color: theme.disabled }]}>
            ANALYZED FORM
          </Text>
        ) : null}

        <Text
          style={[
            styles.analysisWord,
            (analyzedForm || data.lemma).length > 20 && { fontSize: 20 },
            { color: theme.tint },
          ]}
        >
          {analyzedForm || data.lemma}
        </Text>

        {data.ipa ? (
          <Text style={[styles.ipaText, { color: theme.disabled }]}>
            {data.ipa}
          </Text>
        ) : null}

        {hasDistinctLemma ? (
          <View style={styles.baseFormContainer}>
            <Text style={[styles.formLabel, { color: theme.disabled }]}>
              BASE FORM
            </Text>
            <Text style={[styles.baseFormWord, { color: theme.tint }]}>
              {data.lemma}
            </Text>
          </View>
        ) : null}

        {data.part_of_speech ? (
          <Text style={[styles.posText, { color: theme.text }]}>
            {data.part_of_speech}
          </Text>
        ) : null}
      </View>

      {grammarEntries.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Grammar
          </Text>

          {grammarEntries.map(([key, value]) => (
            <View key={key} style={styles.grammarRow}>
              <Text style={[styles.grammarKey, { color: theme.disabled }]}>
                {key.replace(/_/g, ' ')}
              </Text>
              <Text style={[styles.grammarValue, { color: theme.text }]}>
                {String(value)}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {data.explanation ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Explanation
          </Text>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            {data.explanation}
          </Text>
        </View>
      ) : null}

      {synonyms.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Synonyms
          </Text>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            {synonyms.join('  •  ')}
          </Text>
        </View>
      ) : null}

      {examples.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Examples
          </Text>

          {examples.map((example, index) => (
            <View
              key={`${example.source}-${index}`}
              style={[styles.exampleCard, { borderColor: theme.disabled }]}
            >
              <Text style={[styles.exampleSource, { color: theme.text }]}>
                {example.source}
              </Text>
              <Text
                style={[styles.exampleTranslation, { color: theme.disabled }]}
              >
                {example.translation}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {data.etymology ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Etymology
          </Text>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            {data.etymology}
          </Text>
        </View>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
  },
  headerCard: {
    width: '100%',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
    marginBottom: 20,
  },
  formLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 6,
  },
  analysisWord: {
    fontSize: 28,
    fontWeight: '700',
    textAlign: 'center',
  },
  ipaText: {
    marginTop: 8,
    fontSize: 18,
  },
  baseFormContainer: {
    width: '100%',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.08)',
    marginTop: 16,
    paddingTop: 12,
  },
  baseFormWord: {
    fontSize: 21,
    fontWeight: '600',
    textAlign: 'center',
  },
  posText: {
    marginTop: 8,
    fontSize: 15,
    fontWeight: '600',
  },
  section: {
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
    flex: 1,
    marginRight: 12,
  },
  grammarValue: {
    fontSize: 14,
    fontWeight: '600',
    maxWidth: '65%',
    textAlign: 'right',
    flexShrink: 1,
  },
  bodyText: {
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
});

export default WordAnalysisCard;
