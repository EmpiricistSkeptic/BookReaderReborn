
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { ExpressionAnalysisData } from './text-analysis.types';

interface ThemeConfig {
  bg: string[];
  disabled: string;
  text: string;
  tint: string;
}

interface ExpressionAnalysisCardProps {
  data: ExpressionAnalysisData;
  theme: ThemeConfig;
}

interface ExampleItem {
  source: string;
  translation: string;
}

const ExpressionAnalysisCard: React.FC<ExpressionAnalysisCardProps> = ({
  data,
  theme,
}) => {
  const isFreeCombination = data.expression_type === 'free_combination';

  return (
    <View style={styles.container}>
      <View style={[styles.headerCard, { backgroundColor: theme.bg[0] }]}>
        <Text style={[styles.formLabel, { color: theme.disabled }]}>
          {isFreeCombination ? 'WORD COMBINATION' : 'EXPRESSION TYPE'}
        </Text>

        <Text style={[styles.analysisWord, { color: theme.tint }]}>
          {data.expression_type.replace(/_/g, ' ')}
        </Text>

        {'style' in data && data.style ? (
          <Text style={[styles.posText, { color: theme.text }]}>
            {data.style}
          </Text>
        ) : null}
      </View>

      {isFreeCombination ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Analysis
          </Text>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            This is a regular word combination, not a fixed expression or idiom.
          </Text>
        </View>
      ) : (
        <>
          {'meaning' in data && data.meaning ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.tint }]}>
                Meaning
              </Text>
              <Text style={[styles.bodyText, { color: theme.text }]}>
                {data.meaning}
              </Text>
            </View>
          ) : null}

          {'literal_translation' in data && data.literal_translation ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.tint }]}>
                Literal translation
              </Text>
              <Text style={[styles.bodyText, { color: theme.text }]}>
                {data.literal_translation}
              </Text>
            </View>
          ) : null}

          {'synonyms' in data &&
          Array.isArray(data.synonyms) &&
          data.synonyms.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.tint }]}>
                Similar expressions
              </Text>
              <Text style={[styles.bodyText, { color: theme.text }]}>
                {data.synonyms.join('  •  ')}
              </Text>
            </View>
          ) : null}

          {'examples' in data &&
          Array.isArray(data.examples) &&
          data.examples.length > 0 ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.tint }]}>
                Examples
              </Text>

              {data.examples.map((example: ExampleItem, index: number) => (
                <View
                  key={`${example.source}-${index}`}
                  style={[
                    styles.exampleCard,
                    { borderColor: theme.disabled },
                  ]}
                >
                  <Text style={[styles.exampleSource, { color: theme.text }]}>
                    {example.source}
                  </Text>
                  <Text
                    style={[
                      styles.exampleTranslation,
                      { color: theme.disabled },
                    ]}
                  >
                    {example.translation}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}

          {'notes' in data && data.notes ? (
            <View style={styles.section}>
              <Text style={[styles.sectionTitle, { color: theme.tint }]}>
                Notes
              </Text>
              <Text style={[styles.bodyText, { color: theme.text }]}>
                {data.notes}
              </Text>
            </View>
          ) : null}
        </>
      )}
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
    fontSize: 22,
    fontWeight: '700',
    textAlign: 'center',
    textTransform: 'capitalize',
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

export default ExpressionAnalysisCard;
