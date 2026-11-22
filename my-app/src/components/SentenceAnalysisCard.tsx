import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type {
  SentenceAnalysisData,
  ThemeConfig,
} from './text-analysis.types';

interface SentenceAnalysisCardProps {
  data: SentenceAnalysisData;
  theme: ThemeConfig;
  selectedText?: string;
}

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

  const chipStyle = {
    backgroundColor: `${theme.tint}18`,
  };

  return (
    <View style={styles.container}>
      {selectedText ? (
        <View style={[styles.headerCard, { backgroundColor: theme.bg[0] }]}>
          <Text style={[styles.eyebrow, { color: theme.disabled }]}>
            SENTENCE ANALYSIS
          </Text>
          <Text style={[styles.selectedText, { color: theme.tint }]}>
            {selectedText}
          </Text>
        </View>
      ) : null}

      {data.structure ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Structure
          </Text>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            {data.structure}
          </Text>
        </View>
      ) : null}

      {breakdown.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Breakdown
          </Text>

          {breakdown.map((item, index) => (
            <View
              key={`${item.text}-${index}`}
              style={[styles.breakdownRow, { borderColor: theme.disabled }]}
            >
              <View style={styles.breakdownHeader}>
                <Text style={[styles.breakdownText, { color: theme.text }]}>
                  {item.text}
                </Text>

                <View style={[styles.rolePill, chipStyle]}>
                  <Text style={[styles.roleLabel, { color: theme.tint }]}>
                    {item.role}
                  </Text>
                </View>
              </View>

              {item.note ? (
                <Text style={[styles.noteText, { color: theme.disabled }]}>
                  {item.note}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      {keyExpressions.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Key expressions
          </Text>

          {keyExpressions.map((item, index) => (
            <View
              key={`${item.text}-${index}`}
              style={[styles.itemCard, { borderColor: theme.disabled }]}
            >
              <View style={styles.expressionHeader}>
                <Text style={[styles.expressionText, { color: theme.tint }]}>
                  {item.text}
                </Text>

                {item.expression_type ? (
                  <View style={[styles.rolePill, chipStyle]}>
                    <Text style={[styles.roleLabel, { color: theme.tint }]}>
                      {item.expression_type.replace(/_/g, ' ')}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={[styles.bodyText, { color: theme.text }]}>
                {item.meaning}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {grammarPoints.length > 0 ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Grammar points
          </Text>

          {grammarPoints.map((item, index) => (
            <View
              key={`${item.title}-${index}`}
              style={[styles.itemCard, { borderColor: theme.disabled }]}
            >
              <Text style={[styles.grammarTitle, { color: theme.text }]}>
                {item.title}
              </Text>
              <Text style={[styles.bodyText, { color: theme.text }]}>
                {item.explanation}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      {data.translation_notes ? (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.tint }]}>
            Translation notes
          </Text>
          <Text style={[styles.bodyText, { color: theme.text }]}>
            {data.translation_notes}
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
    marginBottom: 20,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 10,
  },
  selectedText: {
    fontSize: 19,
    lineHeight: 27,
    fontWeight: '700',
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
  breakdownRow: {
    borderLeftWidth: 3,
    paddingLeft: 12,
    paddingVertical: 8,
    marginBottom: 10,
  },
  breakdownHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginBottom: 4,
  },
  breakdownText: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '600',
    marginRight: 8,
    flexShrink: 1,
  },
  rolePill: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginVertical: 2,
  },
  roleLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  noteText: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 3,
  },
  itemCard: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    marginBottom: 10,
  },
  expressionHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    marginBottom: 6,
  },
  expressionText: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: '700',
    marginRight: 8,
    flexShrink: 1,
  },
  grammarTitle: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    marginBottom: 5,
  },
});

export default SentenceAnalysisCard;
