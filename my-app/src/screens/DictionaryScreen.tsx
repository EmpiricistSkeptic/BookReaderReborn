import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  TextInput,
  Alert,
  ScrollView,
  ActivityIndicator,
  Modal,
} from "react-native";

import { FlashList } from "@shopify/flash-list";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";

import { apiRequest } from "../services/apiService";
import { useFocusEffect } from "@react-navigation/native";

// ============================================================
// TYPES
// ============================================================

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

export interface TranslationEntry {
  id: number;
  original_text: string;
  translated_text: string;
  source_language: string;
  target_language: string;

  source_language_name?: string;
  target_language_name?: string;

  translator_service: string;
  service_name?: string;

  context?: string | null;

  created_at?: string;
  updated_at?: string;

  alternatives: string[];

  word_analysis: WordAnalysis | null;
}

interface PaginatedTranslations {
  results: TranslationEntry[];
  next: string | null;
  previous: string | null;
  count?: number;
}

interface TranslationQueryParams {
  search?: string;
  source_language?: string;
  target_language?: string;
  translator_service?: string;
  has_analysis?: "true" | "false";
}

type AnalysisFilter = "all" | "with" | "without";

interface WordCardProps {
  item: TranslationEntry;
  expanded: boolean;
  isAnalyzing: boolean;
  isDeleting: boolean;
  onToggleExpand: () => void;
  onAnalyze: () => void;
  onDelete: () => void;
  onCopy: (text: string) => void;
}

// ============================================================
// CONSTANTS
// ============================================================

const LANGUAGES: Record<string, string> = {
  ru: "Russian",
  en: "English",
  de: "German",
  fr: "French",
  es: "Spanish",
  it: "Italian",
  pt: "Portuguese",
  pl: "Polish",
  nl: "Dutch",
  ja: "Japanese",
  zh: "Chinese",
  ko: "Korean",
  ar: "Arabic",
  hi: "Hindi",
  tr: "Turkish",
  uk: "Ukrainian",
  bg: "Bulgarian",
  cs: "Czech",
};

const SERVICES: Record<string, string> = {
  deepseek: "DeepSeek",
  deepl: "DeepL",
  microsoft: "Microsoft",
  chatgpt: "ChatGPT",
};

const ANALYSIS_LABELS: Record<AnalysisFilter, string> = {
  all: "All",
  with: "With analysis",
  without: "Without analysis",
};

// ============================================================
// HELPERS
// ============================================================

function useDebounce<T>(
  value: T,
  delay: number
): T {
  const [debouncedValue, setDebouncedValue] =
    useState<T>(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
}

function getNextPageQuery(
  next: string | null
): string | null {
  if (!next) return null;

  try {
    const url = new URL(
      next,
      "https://placeholder.local"
    );

    const cursor =
      url.searchParams.get("cursor");

    if (cursor) {
      return `?cursor=${encodeURIComponent(
        cursor
      )}`;
    }

    const page =
      url.searchParams.get("page");

    if (page) {
      return `?page=${encodeURIComponent(
        page
      )}`;
    }

    return null;
  } catch {
    return null;
  }
}

function buildQueryString(
  params: TranslationQueryParams
): string {
  const query =
    new URLSearchParams();

  if (params.search) {
    query.set(
      "search",
      params.search
    );
  }

  if (params.source_language) {
    query.set(
      "source_language",
      params.source_language
    );
  }

  if (params.target_language) {
    query.set(
      "target_language",
      params.target_language
    );
  }

  if (params.translator_service) {
    query.set(
      "translator_service",
      params.translator_service
    );
  }

  if (params.has_analysis) {
    query.set(
      "has_analysis",
      params.has_analysis
    );
  }

  const queryString =
    query.toString();

  return queryString
    ? `?${queryString}`
    : "";
}

function getLanguageName(
  code?: string,
  fallback?: string
): string {
  if (!code) {
    return fallback || "";
  }

  return (
    LANGUAGES[code] ||
    fallback ||
    code
  );
}

function getServiceName(
  code?: string,
  fallback?: string
): string {
  if (!code) {
    return fallback || "";
  }

  return (
    SERVICES[code] ||
    fallback ||
    code
  );
}

function formatGrammarKey(
  key: string
): string {
  return key
    .replace(/_/g, " ")
    .replace(
      /\b\w/g,
      (char) => char.toUpperCase()
    );
}

function getAnalysisFilterValue(
  filter: AnalysisFilter
): "true" | "false" | undefined {
  if (filter === "with") {
    return "true";
  }

  if (filter === "without") {
    return "false";
  }

  return undefined;
}

// ============================================================
// MAIN SCREEN
// ============================================================

export default function DictionaryScreen() {
  const insets =
    useSafeAreaInsets();

  // ----------------------------------------------------------
  // SEARCH
  // ----------------------------------------------------------

  const [query, setQuery] =
    useState("");

  const debouncedQuery =
    useDebounce(
      query,
      450
    );

  // ----------------------------------------------------------
  // FILTERS
  // ----------------------------------------------------------

  const [sourceLanguage, setSourceLanguage] =
    useState<string | null>(null);

  const [targetLanguage, setTargetLanguage] =
    useState<string | null>(null);

  const [selectedService, setSelectedService] =
    useState<string | null>(null);

  const [analysisFilter, setAnalysisFilter] =
    useState<AnalysisFilter>("all");

  const [filtersVisible, setFiltersVisible] =
    useState(false);

  // ----------------------------------------------------------
  // DATA
  // ----------------------------------------------------------

  const [words, setWords] =
    useState<TranslationEntry[]>([]);

  const [isLoading, setIsLoading] =
    useState(true);

  const [isMoreLoading, setIsMoreLoading] =
    useState(false);

  const [nextPageQuery, setNextPageQuery] =
    useState<string | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  // ----------------------------------------------------------
  // CARD STATE
  // ----------------------------------------------------------

  const [expandedIds, setExpandedIds] =
    useState<Set<number>>(
      new Set()
    );

  const [analyzingIds, setAnalyzingIds] =
    useState<Set<number>>(
      new Set()
    );

  const [deletingIds, setDeletingIds] =
    useState<Set<number>>(
      new Set()
    );

  // ----------------------------------------------------------
  // REFS
  // ----------------------------------------------------------

  const nextPageQueryRef =
    useRef<string | null>(null);

  const isMoreLoadingRef =
    useRef(false);

  const isLoadingRef =
    useRef(true);

  const queryParamsRef =
    useRef<TranslationQueryParams>({});
  
  const hasFocusedOnceRef =
    useRef(false);

  // ----------------------------------------------------------
  // BUILD CURRENT PARAMS
  // ----------------------------------------------------------

  const currentParams = useMemo(
    (): TranslationQueryParams => {
      const params: TranslationQueryParams =
        {};

      if (
        debouncedQuery.trim()
      ) {
        params.search =
          debouncedQuery.trim();
      }

      if (sourceLanguage) {
        params.source_language =
          sourceLanguage;
      }

      if (targetLanguage) {
        params.target_language =
          targetLanguage;
      }

      if (selectedService) {
        params.translator_service =
          selectedService;
      }

      const hasAnalysis =
        getAnalysisFilterValue(
          analysisFilter
        );

      if (hasAnalysis) {
        params.has_analysis =
          hasAnalysis;
      }

      return params;
    },
    [
      debouncedQuery,
      sourceLanguage,
      targetLanguage,
      selectedService,
      analysisFilter,
    ]
  );

  // ----------------------------------------------------------
  // FETCH TRANSLATIONS
  // ----------------------------------------------------------

  const fetchTranslations =
    useCallback(
      async (
        pageQuery: string | null,
        params: TranslationQueryParams
      ) => {
        const isInitial =
          pageQuery === null;

        if (
          !isInitial &&
          isMoreLoadingRef.current
        ) {
          return;
        }

        if (isInitial) {
          setIsLoading(true);
          isLoadingRef.current =
            true;
        } else {
          setIsMoreLoading(true);
          isMoreLoadingRef.current =
            true;
        }

        setError(null);

        try {
          const baseQuery =
            buildQueryString(
              params
            );

          let endpoint =
            `/translations/${baseQuery}`;

          if (pageQuery) {
            const pageParams =
              pageQuery.startsWith("?")
                ? pageQuery.substring(1)
                : pageQuery;

            endpoint =
              pageParams.length > 0
                ? `/translations/?${pageParams}`
                : `/translations/`;
          }

          const response =
            await apiRequest<
              | PaginatedTranslations
              | TranslationEntry[]
            >(
              endpoint,
              "GET"
            );

          if (!response) {
            throw new Error(
              "Empty response from /translations/"
            );
          }

          let newWords: TranslationEntry[] =
            [];

          let next: string | null =
            null;

          if (
            Array.isArray(response)
          ) {
            newWords =
              response;

            next = null;
          } else {
            newWords =
              response.results || [];

            next =
              getNextPageQuery(
                response.next
              );
          }

          setWords(
            (previous) => {
              if (isInitial) {
                return newWords;
              }

              const existingIds =
                new Set(
                  previous.map(
                    (item) =>
                      item.id
                  )
                );

              const uniqueNewWords =
                newWords.filter(
                  (item) =>
                    !existingIds.has(
                      item.id
                    )
                );

              return [
                ...previous,
                ...uniqueNewWords,
              ];
            }
          );

          setNextPageQuery(
            next
          );

          nextPageQueryRef.current =
            next;
        } catch (
          err: any
        ) {
          console.error(
            "Failed to load dictionary:",
            err
          );

          setError(
            err?.message ||
              "Failed to load translations."
          );
        } finally {
          setIsLoading(false);

          isLoadingRef.current =
            false;

          setIsMoreLoading(
            false
          );

          isMoreLoadingRef.current =
            false;
        }
      },
      []
    );

  // ----------------------------------------------------------
  // LOAD WHEN FILTERS / SEARCH CHANGE
  // ----------------------------------------------------------

  useEffect(() => {
    queryParamsRef.current =
      currentParams;

    setExpandedIds(
      new Set()
    );

    fetchTranslations(
      null,
      currentParams
    );
  }, [
    currentParams,
    fetchTranslations,
  ]);

  useFocusEffect(
    useCallback(() => {
      if (!hasFocusedOnceRef.current) {
        hasFocusedOnceRef.current = true;
        return;
      }

      setWords([]);
      setNextPageQuery(null);
      nextPageQueryRef.current = null;

      setExpandedIds(new Set());

      fetchTranslations(
        null,
        queryParamsRef.current
      );
    }, [fetchTranslations])
  );

  // ----------------------------------------------------------
  // LOAD MORE
  // ----------------------------------------------------------

  const handleLoadMore =
    useCallback(() => {
      const next =
        nextPageQueryRef.current;

      if (
        !next ||
        isMoreLoadingRef.current ||
        isLoadingRef.current
      ) {
        return;
      }

      fetchTranslations(
        next,
        queryParamsRef.current
      );
    }, [
      fetchTranslations,
    ]);

  // ----------------------------------------------------------
  // RESET FILTERS
  // ----------------------------------------------------------

  const handleResetFilters =
    useCallback(() => {
      setQuery("");
      setSourceLanguage(
        null
      );
      setTargetLanguage(
        null
      );
      setSelectedService(
        null
      );
      setAnalysisFilter(
        "all"
      );
      setFiltersVisible(
        false
      );
    }, []);

  // ----------------------------------------------------------
  // TOGGLE EXPANDED CARD
  // ----------------------------------------------------------

  const toggleExpanded =
    useCallback(
      (id: number) => {
        setExpandedIds(
          (previous) => {
            const next =
              new Set(
                previous
              );

            if (
              next.has(id)
            ) {
              next.delete(id);
            } else {
              next.add(id);
            }

            return next;
          }
        );
      },
      []
    );

  // ----------------------------------------------------------
  // ANALYZE WORD
  // ----------------------------------------------------------

  const handleAnalyze =
    useCallback(
      async (
        translationId: number
      ) => {
        setAnalyzingIds(
          (previous) => {
            const next =
              new Set(
                previous
              );

            next.add(
              translationId
            );

            return next;
          }
        );

        try {
          const analysis =
            await apiRequest<WordAnalysis>(
              `/translations/${translationId}/word-analysis/`,
              "POST"
            );

          if (!analysis) {
            throw new Error(
              "Empty analysis response."
            );
          }

          setWords(
            (previous) =>
              previous.map(
                (item) =>
                  item.id ===
                  translationId
                    ? {
                        ...item,
                        word_analysis:
                          analysis,
                      }
                    : item
              )
          );

          setExpandedIds(
            (previous) => {
              const next =
                new Set(
                  previous
                );

              next.add(
                translationId
              );

              return next;
            }
          );
        } catch (
          err: any
        ) {
          console.error(
            "Failed to analyze word:",
            err
          );

          Alert.alert(
            "Analysis Error",
            err?.message ||
              "Could not analyze this word."
          );
        } finally {
          setAnalyzingIds(
            (previous) => {
              const next =
                new Set(
                  previous
                );

              next.delete(
                translationId
              );

              return next;
            }
          );
        }
      },
      []
    );

  // ----------------------------------------------------------
  // DELETE WORD
  // ----------------------------------------------------------

  const handleDelete =
    useCallback(
      (
        translation: TranslationEntry
      ) => {
        Alert.alert(
          "Delete translation",
          `Remove "${translation.original_text}" from your dictionary?`,
          [
            {
              text: "Cancel",
              style: "cancel",
            },
            {
              text: "Delete",
              style: "destructive",
              onPress:
                async () => {
                  setDeletingIds(
                    (previous) => {
                      const next =
                        new Set(
                          previous
                        );

                      next.add(
                        translation.id
                      );

                      return next;
                    }
                  );

                  try {
                    await apiRequest(
                      `/translations/${translation.id}/`,
                      "DELETE"
                    );

                    setWords(
                      (previous) =>
                        previous.filter(
                          (item) =>
                            item.id !==
                            translation.id
                        )
                    );

                    setExpandedIds(
                      (previous) => {
                        const next =
                          new Set(
                            previous
                          );

                        next.delete(
                          translation.id
                        );

                        return next;
                      }
                    );
                  } catch (
                    err: any
                  ) {
                    console.error(
                      "Failed to delete translation:",
                      err
                    );

                    Alert.alert(
                      "Delete Error",
                      err?.message ||
                        "Could not delete this translation."
                    );
                  } finally {
                    setDeletingIds(
                      (previous) => {
                        const next =
                          new Set(
                            previous
                          );

                        next.delete(
                          translation.id
                        );

                        return next;
                      }
                    );
                  }
                },
            },
          ]
        );
      },
      []
    );

  // ----------------------------------------------------------
  // COPY
  // ----------------------------------------------------------

  const handleCopy =
    useCallback(
      async (
        text: string
      ) => {
        await Clipboard.setStringAsync(
          text
        );

        Alert.alert(
          "Copied",
          text
        );
      },
      []
    );

  // ----------------------------------------------------------
  // RENDER
  // ----------------------------------------------------------

  const renderItem =
    useCallback(
      ({
        item,
      }: {
        item: TranslationEntry;
      }) => (
        <WordCard
          item={item}
          expanded={expandedIds.has(
            item.id
          )}
          isAnalyzing={analyzingIds.has(
            item.id
          )}
          isDeleting={deletingIds.has(
            item.id
          )}
          onToggleExpand={() =>
            toggleExpanded(
              item.id
            )
          }
          onAnalyze={() =>
            handleAnalyze(
              item.id
            )
          }
          onDelete={() =>
            handleDelete(item)
          }
          onCopy={handleCopy}
        />
      ),
      [
        expandedIds,
        analyzingIds,
        deletingIds,
        toggleExpanded,
        handleAnalyze,
        handleDelete,
        handleCopy,
      ]
    );

  // ----------------------------------------------------------
  // ACTIVE FILTER COUNT
  // ----------------------------------------------------------

  const activeFilterCount =
    Number(
      sourceLanguage !== null
    ) +
    Number(
      targetLanguage !== null
    ) +
    Number(
      selectedService !== null
    ) +
    Number(
      analysisFilter !== "all"
    );

  const filterButtonLabel =
    activeFilterCount > 0
      ? `Filters (${activeFilterCount})`
      : "Filters";

  return (
    <LinearGradient
      colors={[
        "#1e3c72",
        "#2a5298",
      ]}
      style={[
        styles.container,
        {
          paddingBottom:
            insets.bottom || 16,
        },
      ]}
    >
      {/* ====================================================== */}
      {/* HEADER                                                */}
      {/* ====================================================== */}

      <View style={styles.header}>
        <LinearGradient
          colors={[
            "#4e7ac7",
            "#385a94",
          ]}
          style={styles.logoCircle}
        >
          <Text style={styles.logoIcon}>
            📚
          </Text>
        </LinearGradient>

        <View
          style={styles.headerTextBlock}
        >
          <Text
            style={styles.title}
          >
            Dictionary
          </Text>
        </View>

        <Text
          style={styles.subtitle}
        >
          Your personal English vocabulary
        </Text>

        <LinearGradient
          colors={[
            "#fff",
            "rgba(255,255,255,0)",
          ]}
          start={{
            x: 0.2,
            y: 0,
          }}
          end={{
            x: 0.8,
            y: 0,
          }}
          style={
            styles.subtitleUnderline
          }
        />
      </View>

      {/* ====================================================== */}
      {/* CONTENT                                               */}
      {/* ====================================================== */}

      <View
        style={styles.listContainer}
      >
        {/* ================================================== */}
        {/* SEARCH + FILTER BUTTON                            */}
        {/* ================================================== */}

        <View
          style={styles.controlsRow}
        >
          <View
            style={styles.searchBox}
          >
            <Ionicons
              name="search"
              size={18}
              color="rgba(255,255,255,0.8)"
            />

            <TextInput
              placeholder="Search word or translation"
              placeholderTextColor="rgba(255,255,255,0.6)"
              value={query}
              onChangeText={
                setQuery
              }
              style={
                styles.searchInput
              }
              autoCorrect={false}
              autoCapitalize="none"
            />

            {query.length > 0 && (
              <TouchableOpacity
                onPress={() =>
                  setQuery("")
                }
              >
                <Ionicons
                  name="close-circle"
                  size={18}
                  color="rgba(255,255,255,0.6)"
                />
              </TouchableOpacity>
            )}
          </View>

          <TouchableOpacity
            style={
              styles.filterButton
            }
            onPress={() =>
              setFiltersVisible(
                true
              )
            }
          >
            <Ionicons
              name="options-outline"
              size={20}
              color="#1e3c72"
            />

            <Text
              style={
                styles.filterButtonText
              }
            >
              {filterButtonLabel}
            </Text>
          </TouchableOpacity>
        </View>

        {/* ================================================== */}
        {/* ACTIVE FILTER SUMMARY                             */}
        {/* ================================================== */}

        {activeFilterCount > 0 && (
          <View
            style={
              styles.activeFiltersContainer
            }
          >
            <ScrollView
              horizontal
              style={
                styles.activeFiltersScroll
              }
              contentContainerStyle={
                styles.activeFiltersRow
              }
              showsHorizontalScrollIndicator={
                false
              }
              bounces={false}
            >
              {sourceLanguage ||
              targetLanguage ? (
                <View
                  style={
                    styles.activeFilterChip
                  }
                >
                  <Ionicons
                    name="language-outline"
                    size={13}
                    color="#fff"
                  />

                  <Text
                    style={
                      styles.activeFilterText
                    }
                    numberOfLines={
                      1
                    }
                  >
                    {sourceLanguage
                      ? sourceLanguage.toUpperCase()
                      : "ALL"}
                    {" → "}
                    {targetLanguage
                      ? targetLanguage.toUpperCase()
                      : "ALL"}
                  </Text>
                </View>
              ) : null}

              {selectedService ? (
                <View
                  style={
                    styles.activeFilterChip
                  }
                >
                  <Text
                    style={
                      styles.activeFilterText
                    }
                    numberOfLines={
                      1
                    }
                  >
                    {getServiceName(
                      selectedService
                    )}
                  </Text>
                </View>
              ) : null}

              {analysisFilter !==
              "all" ? (
                <View
                  style={
                    styles.activeFilterChip
                  }
                >
                  <Ionicons
                    name="analytics-outline"
                    size={13}
                    color="#fff"
                  />

                  <Text
                    style={
                      styles.activeFilterText
                    }
                    numberOfLines={
                      1
                    }
                  >
                    {
                      ANALYSIS_LABELS[
                        analysisFilter
                      ]
                    }
                  </Text>
                </View>
              ) : null}

              <TouchableOpacity
                style={
                  styles.clearFiltersChip
                }
                onPress={
                  handleResetFilters
                }
              >
                <Ionicons
                  name="close"
                  size={13}
                  color="#fff"
                />

                <Text
                  style={
                    styles.clearFiltersText
                  }
                >
                  Clear
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        )}

        {/* ================================================== */}
        {/* LIST                                               */}
        {/* ================================================== */}

        <View
          style={
            styles.listWrapper
          }
        >
          {isLoading &&
          words.length === 0 ? (
            <View
              style={
                styles.centeredContainer
              }
            >
              <ActivityIndicator
                size="large"
                color="#fff"
              />

              <Text
                style={
                  styles.loadingTitle
                }
              >
                Loading dictionary...
              </Text>
            </View>
          ) : error ? (
            <View
              style={
                styles.centeredContainer
              }
            >
              <Ionicons
                name="cloud-offline-outline"
                size={48}
                color="rgba(255,255,255,0.5)"
              />

              <Text
                style={
                  styles.emptyTitle
                }
              >
                Error loading dictionary
              </Text>

              <Text
                style={
                  styles.emptySubtitle
                }
              >
                {error}
              </Text>

              <TouchableOpacity
                style={
                  styles.tryAgainButton
                }
                onPress={() =>
                  fetchTranslations(
                    null,
                    queryParamsRef.current
                  )
                }
              >
                <Text
                  style={
                    styles.tryAgainButtonText
                  }
                >
                  Try Again
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <FlashList<TranslationEntry>
              data={words}
              renderItem={renderItem}
              keyExtractor={(item) =>
                String(item.id)
              }
              contentContainerStyle={{
                paddingTop: 4,
                paddingBottom: 120,
              }}
              showsVerticalScrollIndicator={
                false
              }
              onEndReached={
                handleLoadMore
              }
              onEndReachedThreshold={
                0.5
              }
              ListFooterComponent={
                isMoreLoading ? (
                  <View
                    style={
                      styles.footerLoader
                    }
                  >
                    <ActivityIndicator
                      size="small"
                      color="#fff"
                    />
                  </View>
                ) : null
              }
              ListEmptyComponent={
                <View
                  style={
                    styles.centeredContainer
                  }
                >
                  <Ionicons
                    name="book-outline"
                    size={48}
                    color="rgba(255,255,255,0.5)"
                  />

                  <Text
                    style={
                      styles.emptyTitle
                    }
                  >
                    No translations found
                  </Text>

                  <Text
                    style={
                      styles.emptySubtitle
                    }
                  >
                    Try different filters
                    or search.
                  </Text>
                </View>
              }
            />
          )}
        </View>
      </View>

      {/* ====================================================== */}
      {/* FILTER MODAL                                          */}
      {/* ====================================================== */}

      <Modal
        visible={filtersVisible}
        transparent
        animationType="slide"
        onRequestClose={() =>
          setFiltersVisible(
            false
          )
        }
      >
        <View
          style={
            styles.filterModalOverlay
          }
        >
          <View
            style={
              styles.filterModal
            }
          >
            <View
              style={
                styles.filterModalHeader
              }
            >
              <View>
                <Text
                  style={
                    styles.filterModalTitle
                  }
                >
                  Filters
                </Text>

                <Text
                  style={
                    styles.filterModalSubtitle
                  }
                >
                  Refine your dictionary
                </Text>
              </View>

              <TouchableOpacity
                style={
                  styles.modalCloseButton
                }
                onPress={() =>
                  setFiltersVisible(
                    false
                  )
                }
              >
                <Ionicons
                  name="close"
                  size={22}
                  color="#fff"
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={
                false
              }
              contentContainerStyle={
                styles.filterModalContent
              }
            >
              {/* SOURCE LANGUAGE */}

              <Text
                style={
                  styles.filterSectionTitle
                }
              >
                Source language
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={
                  false
                }
                contentContainerStyle={
                  styles.filterOptionsRow
                }
              >
                <FilterOption
                  label="All"
                  active={
                    sourceLanguage ===
                    null
                  }
                  onPress={() =>
                    setSourceLanguage(
                      null
                    )
                  }
                />

                {Object.entries(
                  LANGUAGES
                ).map(
                  ([
                    code,
                    name,
                  ]) => (
                    <FilterOption
                      key={
                        `source-${code}`
                      }
                      label={`${code.toUpperCase()} · ${name}`}
                      active={
                        sourceLanguage ===
                        code
                      }
                      onPress={() =>
                        setSourceLanguage(
                          code
                        )
                      }
                    />
                  )
                )}
              </ScrollView>

              {/* TARGET LANGUAGE */}

              <Text
                style={[
                  styles.filterSectionTitle,
                  {
                    marginTop: 22,
                  },
                ]}
              >
                Target language
              </Text>

              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={
                  false
                }
                contentContainerStyle={
                  styles.filterOptionsRow
                }
              >
                <FilterOption
                  label="All"
                  active={
                    targetLanguage ===
                    null
                  }
                  onPress={() =>
                    setTargetLanguage(
                      null
                    )
                  }
                />

                {Object.entries(
                  LANGUAGES
                ).map(
                  ([
                    code,
                    name,
                  ]) => (
                    <FilterOption
                      key={
                        `target-${code}`
                      }
                      label={`${code.toUpperCase()} · ${name}`}
                      active={
                        targetLanguage ===
                        code
                      }
                      onPress={() =>
                        setTargetLanguage(
                          code
                        )
                      }
                    />
                  )
                )}
              </ScrollView>

              {/* SERVICE */}

              <Text
                style={[
                  styles.filterSectionTitle,
                  {
                    marginTop: 22,
                  },
                ]}
              >
                Translation service
              </Text>

              <View
                style={
                  styles.filterGrid
                }
              >
                <FilterOption
                  label="All"
                  active={
                    selectedService ===
                    null
                  }
                  onPress={() =>
                    setSelectedService(
                      null
                    )
                  }
                />

                {Object.entries(
                  SERVICES
                ).map(
                  ([
                    code,
                    name,
                  ]) => (
                    <FilterOption
                      key={`service-${code}`}
                      label={name}
                      active={
                        selectedService ===
                        code
                      }
                      onPress={() =>
                        setSelectedService(
                          code
                        )
                      }
                    />
                  )
                )}
              </View>

              {/* ANALYSIS */}

              <Text
                style={[
                  styles.filterSectionTitle,
                  {
                    marginTop: 22,
                  },
                ]}
              >
                Word analysis
              </Text>

              <View
                style={
                  styles.filterGrid
                }
              >
                {(
                  Object.entries(
                    ANALYSIS_LABELS
                  ) as [
                    AnalysisFilter,
                    string
                  ][]
                ).map(
                  ([
                    value,
                    label,
                  ]) => (
                    <FilterOption
                      key={
                        `analysis-${value}`
                      }
                      label={label}
                      active={
                        analysisFilter ===
                        value
                      }
                      onPress={() =>
                        setAnalysisFilter(
                          value
                        )
                      }
                    />
                  )
                )}
              </View>
            </ScrollView>

            <View
              style={
                styles.filterModalFooter
              }
            >
              <TouchableOpacity
                style={
                  styles.clearAllButton
                }
                onPress={
                  handleResetFilters
                }
              >
                <Text
                  style={
                    styles.clearAllButtonText
                  }
                >
                  Clear all
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={
                  styles.applyFiltersButton
                }
                onPress={() =>
                  setFiltersVisible(
                    false
                  )
                }
              >
                <Text
                  style={
                    styles.applyFiltersButtonText
                  }
                >
                  Done
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

// ============================================================
// WORD CARD
// ============================================================

const WordCard: React.FC<
  WordCardProps
> = React.memo(
  ({
    item,
    expanded,
    isAnalyzing,
    isDeleting,
    onToggleExpand,
    onAnalyze,
    onDelete,
    onCopy,
  }) => {
    const fadeAnim =
      useRef(
        new Animated.Value(0)
      ).current;

    const slideAnim =
      useRef(
        new Animated.Value(14)
      ).current;

    useEffect(() => {
      Animated.parallel([
        Animated.timing(
          fadeAnim,
          {
            toValue: 1,
            duration: 280,
            useNativeDriver: true,
          }
        ),
        Animated.timing(
          slideAnim,
          {
            toValue: 0,
            duration: 280,
            useNativeDriver: true,
          }
        ),
      ]).start();
    }, [
      fadeAnim,
      slideAnim,
    ]);

    const analysis =
      item.word_analysis;

    const sourceName =
      getLanguageName(
        item.source_language,
        item.source_language_name
      );

    const targetName =
      getLanguageName(
        item.target_language,
        item.target_language_name
      );

    const serviceName =
      getServiceName(
        item.translator_service,
        item.service_name
      );

    const grammarEntries =
      analysis
        ? Object.entries(
            analysis.grammar ||
              {}
          ).filter(
            ([, value]) =>
              value !== null &&
              value !== ""
          )
        : [];

    return (
      <Animated.View
        style={[
          styles.bookItemShadow,
          {
            opacity:
              fadeAnim,
            transform: [
              {
                translateY:
                  slideAnim,
              },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={[
            "rgba(255,255,255,0.12)",
            "rgba(67,97,158,0.14)",
          ]}
          style={
            styles.bookItemBorder
          }
        >
          <View
            style={
              styles.bookItem
            }
          >
            {/* TOP ROW */}

            <View
              style={
                styles.cardTopRow
              }
            >
              <View
                style={
                  styles.cardWordBlock
                }
              >
                <Text
                  style={
                    styles.bookTitle
                  }
                  numberOfLines={
                    2
                  }
                >
                  {item.original_text}
                </Text>

                <View
                  style={
                    styles.metaRow
                  }
                >
                  <View
                    style={
                      styles.languageBadge
                    }
                  >
                    <Text
                      style={
                        styles.languageBadgeText
                      }
                    >
                      {item.source_language.toUpperCase()}
                    </Text>

                    <Text
                      style={
                        styles.languageArrow
                      }
                    >
                      →
                    </Text>

                    <Text
                      style={
                        styles.languageBadgeText
                      }
                    >
                      {item.target_language.toUpperCase()}
                    </Text>
                  </View>

                  <Text
                    style={
                      styles.languageName
                    }
                  >
                    {sourceName}
                    {" → "}
                    {targetName}
                  </Text>
                </View>
              </View>

              <View
                style={
                  styles.cardActions
                }
              >
                <TouchableOpacity
                  style={
                    styles.iconActionButton
                  }
                  onPress={() =>
                    onCopy(
                      item.translated_text
                    )
                  }
                  disabled={
                    isDeleting
                  }
                >
                  <Ionicons
                    name="copy-outline"
                    size={18}
                    color="rgba(255,255,255,0.75)"
                  />
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.iconActionButton,
                    styles.deleteButton,
                  ]}
                  onPress={
                    onDelete
                  }
                  disabled={
                    isDeleting
                  }
                >
                  {isDeleting ? (
                    <ActivityIndicator
                      size="small"
                      color="#fff"
                    />
                  ) : (
                    <Ionicons
                      name="trash-outline"
                      size={18}
                      color="#ffb4b4"
                    />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            {/* TRANSLATION */}

            <View
              style={
                styles.translationArea
              }
            >
              <Text
                style={
                  styles.translationLabel
                }
              >
                {targetName.toUpperCase()}
              </Text>

              <Text
                style={
                  styles.translationValue
                }
              >
                {item.translated_text}
              </Text>
            </View>

            {/* ALTERNATIVES */}

            {item.alternatives &&
              item.alternatives
                .length > 0 && (
                <View
                  style={
                    styles.alternativesPreview
                  }
                >
                  <Text
                    style={
                      styles.alternativesPreviewLabel
                    }
                  >
                    OTHER OPTIONS
                  </Text>

                  <Text
                    style={
                      styles.alternativesPreviewText
                    }
                    numberOfLines={
                      expanded
                        ? undefined
                        : 1
                    }
                  >
                    {item.alternatives.join(
                      "  •  "
                    )}
                  </Text>
                </View>
              )}

            {/* ANALYSIS STATUS */}

            {!analysis ? (
              <View
                style={
                  styles.analysisActionRow
                }
              >
                <View
                  style={
                    styles.notAnalyzedBlock
                  }
                >
                  <Ionicons
                    name="analytics-outline"
                    size={17}
                    color="rgba(255,255,255,0.5)"
                  />

                  <Text
                    style={
                      styles.notAnalyzedText
                    }
                  >
                    Word analysis not generated
                  </Text>
                </View>

                <TouchableOpacity
                  style={
                    styles.analyzeButton
                  }
                  onPress={
                    onAnalyze
                  }
                  disabled={
                    isAnalyzing
                  }
                >
                  {isAnalyzing ? (
                    <ActivityIndicator
                      size="small"
                      color="#fff"
                    />
                  ) : (
                    <Ionicons
                      name="sparkles-outline"
                      size={16}
                      color="#fff"
                    />
                  )}

                  <Text
                    style={
                      styles.analyzeButtonText
                    }
                  >
                    {isAnalyzing
                      ? "Analyzing..."
                      : "Analyze"}
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={
                  styles.analysisToggle
                }
                onPress={
                  onToggleExpand
                }
              >
                <View
                  style={
                    styles.analysisToggleLeft
                  }
                >
                  <Ionicons
                    name="analytics-outline"
                    size={18}
                    color="#8ED5FC"
                  />

                  <Text
                    style={
                      styles.analysisToggleText
                    }
                  >
                    {expanded
                      ? "Hide analysis"
                      : "Show analysis"}
                  </Text>
                </View>

                <Ionicons
                  name={
                    expanded
                      ? "chevron-up"
                      : "chevron-down"
                  }
                  size={20}
                  color="rgba(255,255,255,0.7)"
                />
              </TouchableOpacity>
            )}

            {/* FULL ANALYSIS */}

            {analysis &&
              expanded && (
                <View
                  style={
                    styles.analysisContainer
                  }
                >
                  {/* WORD HEADER */}

                  <View
                    style={
                      styles.analysisHeader
                    }
                  >
                    <Text
                      style={
                        styles.analysisLemma
                      }
                    >
                      {analysis.lemma}
                    </Text>

                    {analysis.ipa ? (
                      <Text
                        style={
                          styles.analysisIpa
                        }
                      >
                        {analysis.ipa}
                      </Text>
                    ) : null}

                    {analysis.part_of_speech ? (
                      <View
                        style={
                          styles.posBadge
                        }
                      >
                        <Text
                          style={
                            styles.posBadgeText
                          }
                        >
                          {
                            analysis.part_of_speech
                          }
                        </Text>
                      </View>
                    ) : null}
                  </View>

                  {/* GRAMMAR */}

                  {grammarEntries.length >
                    0 && (
                    <View
                      style={
                        styles.analysisSection
                      }
                    >
                      <Text
                        style={
                          styles.analysisSectionTitle
                        }
                      >
                        Grammar
                      </Text>

                      <View
                        style={
                          styles.grammarBox
                        }
                      >
                        {grammarEntries.map(
                          ([
                            key,
                            value,
                          ]) => (
                            <View
                              key={
                                key
                              }
                              style={
                                styles.grammarRow
                              }
                            >
                              <Text
                                style={
                                  styles.grammarKey
                                }
                              >
                                {formatGrammarKey(
                                  key
                                )}
                              </Text>

                              <Text
                                style={
                                  styles.grammarValue
                                }
                              >
                                {String(
                                  value
                                )}
                              </Text>
                            </View>
                          )
                        )}
                      </View>
                    </View>
                  )}

                  {/* EXPLANATION */}

                  {analysis.explanation ? (
                    <View
                      style={
                        styles.analysisSection
                      }
                    >
                      <Text
                        style={
                          styles.analysisSectionTitle
                        }
                      >
                        Explanation
                      </Text>

                      <Text
                        style={
                          styles.analysisBodyText
                        }
                      >
                        {
                          analysis.explanation
                        }
                      </Text>
                    </View>
                  ) : null}

                  {/* SYNONYMS */}

                  {Array.isArray(
                    analysis.synonyms
                  ) &&
                  analysis.synonyms.length >
                    0 ? (
                    <View
                      style={
                        styles.analysisSection
                      }
                    >
                      <Text
                        style={
                          styles.analysisSectionTitle
                        }
                      >
                        Synonyms
                      </Text>

                      <Text
                        style={
                          styles.analysisBodyText
                        }
                      >
                        {analysis.synonyms.join(
                          "  •  "
                        )}
                      </Text>
                    </View>
                  ) : null}

                  {/* EXAMPLES */}

                  {Array.isArray(
                    analysis.examples
                  ) &&
                  analysis.examples.length >
                    0 ? (
                    <View
                      style={
                        styles.analysisSection
                      }
                    >
                      <Text
                        style={
                          styles.analysisSectionTitle
                        }
                      >
                        Examples
                      </Text>

                      {analysis.examples.map(
                        (
                          example,
                          index
                        ) => (
                          <View
                            key={`${example.source}-${index}`}
                            style={
                              styles.exampleBox
                            }
                          >
                            <Text
                              style={
                                styles.exampleSource
                              }
                            >
                              {
                                example.source
                              }
                            </Text>

                            <Text
                              style={
                                styles.exampleTranslation
                              }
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

                  {/* ETYMOLOGY */}

                  {analysis.etymology ? (
                    <View
                      style={
                        styles.analysisSection
                      }
                    >
                      <Text
                        style={
                          styles.analysisSectionTitle
                        }
                      >
                        Etymology
                      </Text>

                      <Text
                        style={
                          styles.analysisBodyText
                        }
                      >
                        {
                          analysis.etymology
                        }
                      </Text>
                    </View>
                  ) : null}

                  {/* SERVICE */}

                  <View
                    style={
                      styles.analysisFooter
                    }
                  >
                    <Ionicons
                      name="server-outline"
                      size={14}
                      color="rgba(255,255,255,0.45)"
                    />

                    <Text
                      style={
                        styles.analysisFooterText
                      }
                    >
                      {serviceName}
                    </Text>
                  </View>
                </View>
              )}

            {/* SERVICE */}

            {!expanded && (
              <View
                style={
                  styles.cardFooter
                }
              >
                <Text
                  style={
                    styles.serviceText
                  }
                >
                  {serviceName}
                </Text>

                {item.created_at ? (
                  <Text
                    style={
                      styles.dateText
                    }
                  >
                    {new Date(
                      item.created_at
                    ).toLocaleDateString()}
                  </Text>
                ) : null}
              </View>
            )}
          </View>
        </LinearGradient>
      </Animated.View>
    );
  }
);

WordCard.displayName =
  "WordCard";

// ============================================================
// FILTER OPTION
// ============================================================

interface FilterOptionProps {
  label: string;
  active: boolean;
  onPress: () => void;
}

const FilterOption: React.FC<
  FilterOptionProps
> = ({
  label,
  active,
  onPress,
}) => {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[
        styles.filterOption,
        active &&
          styles.filterOptionActive,
      ]}
    >
      {active ? (
        <Ionicons
          name="checkmark"
          size={15}
          color="#fff"
        />
      ) : null}

      <Text
        style={[
          styles.filterOptionText,
          active &&
            styles.filterOptionTextActive,
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
};

// ============================================================
// STYLES
// ============================================================

const styles =
  StyleSheet.create({
    container: {
      flex: 1,
    },

    // --------------------------------------------------------
    // HEADER
    // --------------------------------------------------------

    header: {
      alignItems: "center",
      paddingTop: 36,
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor:
        "rgba(255,255,255,0.06)",
    },

    logoCircle: {
      width: 64,
      height: 64,
      borderRadius: 32,
      justifyContent:
        "center",
      alignItems: "center",
      marginBottom: 10,
      elevation: 6,
      shadowColor: "#000",
      shadowOffset: {
        width: 0,
        height: 4,
      },
      shadowOpacity: 0.25,
      shadowRadius: 6,
    },

    logoIcon: {
      fontSize: 32,
    },

    headerTextBlock: {
      backgroundColor:
        "rgba(0,0,0,0.12)",
      paddingHorizontal: 18,
      paddingVertical: 6,
      borderRadius: 10,
      marginBottom: 6,
    },

    title: {
      fontSize: 22,
      fontWeight: "700",
      color: "#fff",
    },

    subtitle: {
      fontSize: 14,
      color:
        "rgba(255,255,255,0.85)",
    },

    subtitleUnderline: {
      height: 2,
      width: 40,
      marginTop: 6,
      borderRadius: 1,
      opacity: 0.7,
    },

    // --------------------------------------------------------
    // MAIN CONTENT
    // --------------------------------------------------------

    listContainer: {
      flex: 1,
      paddingHorizontal: 18,
      paddingTop: 12,
    },

    controlsRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    searchBox: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor:
        "rgba(255,255,255,0.06)",
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 12,
      gap: 8,
    },

    searchInput: {
      flex: 1,
      color: "#fff",
      marginLeft: 8,
      fontSize: 14,
    },

    filterButton: {
      minHeight: 44,
      paddingHorizontal: 13,
      borderRadius: 12,
      justifyContent:
        "center",
      alignItems: "center",
      flexDirection: "row",
      gap: 6,
      backgroundColor: "#fff",
    },

    filterButtonText: {
      color: "#1e3c72",
      fontSize: 13,
      fontWeight: "700",
    },

    // --------------------------------------------------------
    // ACTIVE FILTERS — COMPACT
    // --------------------------------------------------------

    activeFiltersContainer: {
      height: 36,
      marginTop: 4,
      marginBottom: 2,
      overflow: "hidden",
    },

    activeFiltersScroll: {
      height: 36,
      flexGrow: 0,
    },

    activeFiltersRow: {
      height: 36,
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 0,
    },

    activeFilterChip: {
      height: 28,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor:
        "rgba(255,255,255,0.14)",
      borderRadius: 10,
      paddingHorizontal: 9,
      flexShrink: 0,
    },

    activeFilterText: {
      color: "#fff",
      fontSize: 11,
      fontWeight: "600",
    },

    clearFiltersChip: {
      height: 28,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor:
        "rgba(231,76,60,0.3)",
      borderRadius: 10,
      paddingHorizontal: 9,
      flexShrink: 0,
    },

    clearFiltersText: {
      color: "#fff",
      fontSize: 11,
      fontWeight: "700",
    },

    // --------------------------------------------------------
    // LIST
    // --------------------------------------------------------

    listWrapper: {
      flex: 1,
      marginTop: 0,
    },

    centeredContainer: {
      flex: 1,
      justifyContent:
        "center",
      alignItems: "center",
      paddingTop: 40,
      paddingHorizontal: 30,
    },

    loadingTitle: {
      marginTop: 12,
      color: "#fff",
      fontSize: 16,
      fontWeight: "600",
    },

    emptyTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: "#fff",
      marginTop: 12,
      textAlign: "center",
    },

    emptySubtitle: {
      fontSize: 14,
      color:
        "rgba(255,255,255,0.7)",
      marginTop: 6,
      textAlign: "center",
    },

    tryAgainButton: {
      marginTop: 20,
      paddingVertical: 8,
      paddingHorizontal: 16,
      backgroundColor:
        "rgba(255,255,255,0.1)",
      borderRadius: 12,
    },

    tryAgainButtonText: {
      color: "#fff",
      fontWeight: "600",
    },

    footerLoader: {
      paddingVertical: 30,
      alignItems: "center",
    },

    // --------------------------------------------------------
    // FILTER MODAL
    // --------------------------------------------------------

    filterModalOverlay: {
      flex: 1,
      justifyContent:
        "flex-end",
      backgroundColor:
        "rgba(0,0,0,0.55)",
    },

    filterModal: {
      maxHeight: "88%",
      backgroundColor:
        "#1b2535",
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingTop: 18,
    },

    filterModalHeader: {
      flexDirection: "row",
      justifyContent:
        "space-between",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingBottom: 16,
    },

    filterModalTitle: {
      color: "#fff",
      fontSize: 22,
      fontWeight: "700",
    },

    filterModalSubtitle: {
      color:
        "rgba(255,255,255,0.55)",
      fontSize: 13,
      marginTop: 4,
    },

    modalCloseButton: {
      width: 38,
      height: 38,
      borderRadius: 19,
      backgroundColor:
        "rgba(255,255,255,0.08)",
      justifyContent:
        "center",
      alignItems: "center",
    },

    filterModalContent: {
      paddingHorizontal: 20,
      paddingBottom: 20,
    },

    filterSectionTitle: {
      color: "#fff",
      fontSize: 15,
      fontWeight: "700",
      marginBottom: 10,
    },

    filterOptionsRow: {
      gap: 8,
      paddingBottom: 4,
    },

    filterGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },

    filterOption: {
      minHeight: 38,
      paddingHorizontal: 12,
      borderRadius: 11,
      backgroundColor:
        "rgba(255,255,255,0.07)",
      borderWidth: 1,
      borderColor:
        "rgba(255,255,255,0.05)",
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },

    filterOptionActive: {
      backgroundColor:
        "rgba(78,122,199,0.8)",
      borderColor:
        "rgba(255,255,255,0.2)",
    },

    filterOptionText: {
      color:
        "rgba(255,255,255,0.75)",
      fontSize: 13,
      fontWeight: "600",
    },

    filterOptionTextActive: {
      color: "#fff",
    },

    filterModalFooter: {
      flexDirection: "row",
      gap: 10,
      paddingHorizontal: 20,
      paddingTop: 12,
      paddingBottom: 20,
      borderTopWidth: 1,
      borderTopColor:
        "rgba(255,255,255,0.06)",
    },

    clearAllButton: {
      flex: 1,
      minHeight: 46,
      borderRadius: 12,
      justifyContent:
        "center",
      alignItems: "center",
      backgroundColor:
        "rgba(255,255,255,0.07)",
    },

    clearAllButtonText: {
      color:
        "rgba(255,255,255,0.8)",
      fontSize: 14,
      fontWeight: "700",
    },

    applyFiltersButton: {
      flex: 1,
      minHeight: 46,
      borderRadius: 12,
      justifyContent:
        "center",
      alignItems: "center",
      backgroundColor:
        "#4e7ac7",
    },

    applyFiltersButtonText: {
      color: "#fff",
      fontSize: 14,
      fontWeight: "700",
    },

    // --------------------------------------------------------
    // CARD
    // --------------------------------------------------------

    bookItemShadow: {
      marginBottom: 14,
      shadowColor: "#000",
      shadowOffset: {
        width: 0,
        height: 6,
      },
      shadowOpacity: 0.25,
      shadowRadius: 6,
      elevation: 6,
    },

    bookItemBorder: {
      borderRadius: 14,
      padding: 1.5,
    },

    bookItem: {
      borderRadius: 12,
      padding: 14,
      backgroundColor:
        "#1c2533",
    },

    cardTopRow: {
      flexDirection: "row",
      justifyContent:
        "space-between",
      alignItems:
        "flex-start",
    },

    cardWordBlock: {
      flex: 1,
      paddingRight: 10,
    },

    bookTitle: {
      fontSize: 20,
      fontWeight: "700",
      color: "#fff",
    },

    metaRow: {
      flexDirection: "row",
      alignItems: "center",
      marginTop: 8,
      gap: 8,
    },

    languageBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor:
        "rgba(255,255,255,0.1)",
    },

    languageBadgeText: {
      fontSize: 11,
      fontWeight: "800",
      color: "#fff",
    },

    languageArrow: {
      color:
        "rgba(255,255,255,0.5)",
      fontSize: 11,
    },

    languageName: {
      color:
        "rgba(255,255,255,0.55)",
      fontSize: 11,
      flexShrink: 1,
    },

    cardActions: {
      flexDirection: "row",
      gap: 6,
    },

    iconActionButton: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor:
        "rgba(255,255,255,0.06)",
      justifyContent:
        "center",
      alignItems: "center",
    },

    deleteButton: {
      backgroundColor:
        "rgba(180,60,60,0.12)",
    },

    translationArea: {
      marginTop: 14,
      paddingTop: 13,
      paddingBottom: 12,
      borderTopWidth: 1,
      borderBottomWidth: 1,
      borderColor:
        "rgba(255,255,255,0.06)",
    },

    translationLabel: {
      color:
        "rgba(255,255,255,0.45)",
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 1,
      marginBottom: 4,
    },

    translationValue: {
      color:
        "rgba(255,255,255,0.95)",
      fontSize: 18,
      fontWeight: "600",
    },

    alternativesPreview: {
      marginTop: 11,
    },

    alternativesPreviewLabel: {
      color:
        "rgba(255,255,255,0.4)",
      fontSize: 10,
      fontWeight: "800",
      letterSpacing: 1,
      marginBottom: 4,
    },

    alternativesPreviewText: {
      color:
        "rgba(255,255,255,0.72)",
      fontSize: 13,
      lineHeight: 19,
    },

    analysisActionRow: {
      marginTop: 14,
      flexDirection: "row",
      alignItems: "center",
      justifyContent:
        "space-between",
      gap: 10,
    },

    notAnalyzedBlock: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
    },

    notAnalyzedText: {
      flex: 1,
      color:
        "rgba(255,255,255,0.45)",
      fontSize: 12,
    },

    analyzeButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent:
        "center",
      gap: 6,
      backgroundColor:
        "#4e7ac7",
      paddingHorizontal: 13,
      paddingVertical: 9,
      borderRadius: 10,
    },

    analyzeButtonText: {
      color: "#fff",
      fontSize: 12,
      fontWeight: "700",
    },

    analysisToggle: {
      marginTop: 14,
      minHeight: 42,
      borderRadius: 11,
      backgroundColor:
        "rgba(142,213,250,0.08)",
      flexDirection: "row",
      alignItems: "center",
      justifyContent:
        "space-between",
      paddingHorizontal: 12,
    },

    analysisToggleLeft: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },

    analysisToggleText: {
      color: "#8ED5FC",
      fontSize: 13,
      fontWeight: "700",
    },

    analysisContainer: {
      marginTop: 14,
      paddingTop: 14,
      borderTopWidth: 1,
      borderTopColor:
        "rgba(255,255,255,0.07)",
    },

    analysisHeader: {
      alignItems:
        "flex-start",
      paddingBottom: 14,
    },

    analysisLemma: {
      color: "#fff",
      fontSize: 24,
      fontWeight: "800",
    },

    analysisIpa: {
      marginTop: 5,
      color:
        "rgba(255,255,255,0.6)",
      fontSize: 15,
    },

    posBadge: {
      marginTop: 8,
      paddingHorizontal: 9,
      paddingVertical: 4,
      borderRadius: 8,
      backgroundColor:
        "rgba(255,255,255,0.08)",
    },

    posBadgeText: {
      color:
        "rgba(255,255,255,0.82)",
      fontSize: 12,
      fontWeight: "700",
      textTransform:
        "uppercase",
    },

    analysisSection: {
      marginTop: 15,
    },

    analysisSectionTitle: {
      color: "#fff",
      fontSize: 14,
      fontWeight: "800",
      marginBottom: 8,
    },

    grammarBox: {
      borderRadius: 10,
      backgroundColor:
        "rgba(255,255,255,0.04)",
      paddingHorizontal: 11,
      paddingVertical: 4,
    },

    grammarRow: {
      flexDirection: "row",
      justifyContent:
        "space-between",
      alignItems: "center",
      paddingVertical: 7,
      borderBottomWidth: 1,
      borderBottomColor:
        "rgba(255,255,255,0.05)",
    },

    grammarKey: {
      color:
        "rgba(255,255,255,0.55)",
      fontSize: 12,
      flex: 1,
    },

    grammarValue: {
      color:
        "rgba(255,255,255,0.9)",
      fontSize: 12,
      fontWeight: "700",
      textAlign: "right",
      maxWidth: "58%",
    },

    analysisBodyText: {
      color:
        "rgba(255,255,255,0.82)",
      fontSize: 14,
      lineHeight: 21,
    },

    exampleBox: {
      borderRadius: 11,
      backgroundColor:
        "rgba(255,255,255,0.04)",
      borderWidth: 1,
      borderColor:
        "rgba(255,255,255,0.06)",
      padding: 11,
      marginBottom: 8,
    },

    exampleSource: {
      color:
        "rgba(255,255,255,0.92)",
      fontSize: 13,
      lineHeight: 19,
      fontWeight: "600",
    },

    exampleTranslation: {
      color:
        "rgba(255,255,255,0.55)",
      fontSize: 12,
      lineHeight: 18,
      marginTop: 5,
    },

    analysisFooter: {
      marginTop: 16,
      paddingTop: 10,
      borderTopWidth: 1,
      borderTopColor:
        "rgba(255,255,255,0.05)",
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },

    analysisFooterText: {
      color:
        "rgba(255,255,255,0.4)",
      fontSize: 11,
    },

    cardFooter: {
      marginTop: 12,
      flexDirection: "row",
      justifyContent:
        "space-between",
      alignItems: "center",
    },

    serviceText: {
      color:
        "rgba(255,255,255,0.4)",
      fontSize: 11,
    },

    dateText: {
      color:
        "rgba(255,255,255,0.3)",
      fontSize: 10,
    },
  });