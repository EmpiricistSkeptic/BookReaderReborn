// Shared TypeScript contracts for translation and text analysis.
// These interfaces mirror the Django REST Framework serializers and
// the Pydantic response schemas used by the backend.

// ============================================================
// TRANSLATION
// ============================================================

export type SelectionForm = 'word' | 'multi_token' | 'unknown';

export interface TranslationResult {
  id?: number;
  success?: boolean;
  original_text?: string;
  translated_text?: string;
  alternatives?: string[];
  source_language?: string;
  target_language?: string;
  source_language_name?: string;
  target_language_name?: string;
  selection_form?: SelectionForm;
  service?: string;
  service_name?: string;
  confidence?: number | null;
  confidence_percent?: number;
  cached?: boolean;
  timestamp?: string;
  processing_time_ms?: number;
  error?: string;
}

// ============================================================
// SHARED UI TYPES
// ============================================================

export interface ThemeConfig {
  type: string;
  bg: [string, string];
  text: string;
  tint: string;
  disabled: string;
  ui_bg: string;
}

export interface ChunkTranslationState {
  isTranslating: boolean;
  text: string | null;
  error: string | null;
}

// ============================================================
// SHARED ANALYSIS TYPES
// ============================================================

export type AnalysisKind = 'word' | 'expression' | 'sentence';

export interface AnalysisExample {
  source: string;
  translation: string;
}

// ============================================================
// WORD ANALYSIS
// ============================================================

export interface WordAnalysisData {
  lemma: string;
  ipa: string;
  part_of_speech: string;
  grammar: Record<string, string | number | null>;
  explanation: string;
  synonyms: string[];
  examples: AnalysisExample[];
  etymology: string | null;
}

// ============================================================
// EXPRESSION ANALYSIS
// ============================================================

export type FullExpressionType =
  | 'phrasal_verb'
  | 'idiom'
  | 'collocation'
  | 'fixed_expression'
  | 'other';

export interface FullExpressionAnalysisData {
  expression_type: FullExpressionType;
  meaning: string;
  literal_translation: string | null;
  style: string | null;
  synonyms: string[];
  examples: AnalysisExample[];
  notes: string | null;
}

export interface FreeCombinationAnalysisData {
  expression_type: 'free_combination';
  status: 'no_special_expression';
}

export type ExpressionAnalysisData =
  | FullExpressionAnalysisData
  | FreeCombinationAnalysisData;

// ============================================================
// SENTENCE ANALYSIS
// ============================================================

export interface SentenceBreakdownItem {
  text: string;
  role: string;
  note: string | null;
}

export interface SentenceKeyExpression {
  text: string;
  meaning: string;
  expression_type: string | null;
}

export interface SentenceGrammarPoint {
  title: string;
  explanation: string;
}

export interface SentenceAnalysisData {
  structure: string;
  breakdown: SentenceBreakdownItem[];
  key_expressions: SentenceKeyExpression[];
  grammar_points: SentenceGrammarPoint[];
  translation_notes: string | null;
}

// ============================================================
// ANALYSIS RESPONSE
// ============================================================

export interface AnalysisMetadata {
  id: number;
  created_at: string;
  updated_at: string;
}

export interface WordAnalysisResponse extends AnalysisMetadata {
  kind: 'word';
  data: WordAnalysisData;
}

export interface ExpressionAnalysisResponse extends AnalysisMetadata {
  kind: 'expression';
  data: ExpressionAnalysisData;
}

export interface SentenceAnalysisResponse extends AnalysisMetadata {
  kind: 'sentence';
  data: SentenceAnalysisData;
}

export type TextAnalysisResponse =
  | WordAnalysisResponse
  | ExpressionAnalysisResponse
  | SentenceAnalysisResponse;
