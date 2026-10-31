// src/screens/BookDetailScreen.tsx

import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, ScrollView, Image, ActivityIndicator, TouchableOpacity } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../services/apiService';
import { useAppAlert } from '../components/AppAlert';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

// ============================================================
// ТИПЫ
// ============================================================

interface UserProgress {
  last_read_chapter_order?: number;
  last_read_page?: number;
}

interface Chapter {
  id: number | string;
  order: number;
  title: string;
}

interface BookDetail {
  id: number | string;
  title: string;
  authors?: string;
  cover_url?: string | null;
  description?: string;
  chapter_count?: number;
  chapters: Chapter[];
  user_progress?: UserProgress | null;
}

type BookDetailScreenProps = NativeStackScreenProps<RootStackParamList, 'BookDetail'>;

const BookDetailScreen: React.FC<BookDetailScreenProps> = ({ route, navigation }) => {
  const { bookId } = route.params;
  const { showAppAlert, appAlert } = useAppAlert();

  const [bookDetail, setBookDetail] = useState<BookDetail | null>(null);
  // loading == true только до первой загрузки. При повторном фокусе лоадер не показываем:
  // старые данные остаются на экране и тихо обновляются.
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchBookDetails = useCallback(async () => {
    try {
      const data = (await apiRequest(`/books/${bookId}/`)) as BookDetail;
      setBookDetail(data);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Failed to load book data');
      showAppAlert({
        title: 'Error',
        message: e?.message || 'Failed to load book data',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [bookId, showAppAlert]);

  // Срабатывает при первом открытии И при каждом возврате на экран (например, из Reader),
  // поэтому подсветка последней прочитанной главы и кнопка Continue всегда актуальны.
  useFocusEffect(
    useCallback(() => {
      fetchBookDetails();
    }, [fetchBookDetails])
  );

  const handleContinueReading = () => {
    if (!bookDetail) return;

    // Определяем начальную главу и страницу. Если прогресса нет, начинаем с 1 главы, 1 страницы.
    const startChapterOrder = bookDetail.user_progress?.last_read_chapter_order || 1;
    const startPage = bookDetail.user_progress?.last_read_page || 1;

    console.log(`[Continue Reading] Navigating to Chapter: ${startChapterOrder}, Page: ${startPage}`);

    navigation.navigate('BookReader', {
      bookId: bookDetail.id,
      initialChapterOrder: startChapterOrder,
      initialLastReadPage: startPage,
    });
  };

  const handleChapterPress = (chapter: Chapter) => {
    if (!bookDetail) return;

    // Проверяем, является ли выбранная глава той, на которой остановился пользователь
    const isLastReadChapter = chapter.order === bookDetail.user_progress?.last_read_chapter_order;
    // Если да - берем последнюю страницу, если нет - начинаем с первой.
    const startPage = isLastReadChapter ? bookDetail.user_progress?.last_read_page || 1 : 1;

    console.log(`[Chapter Press] Navigating to Chapter: ${chapter.order}, Page: ${startPage}`);

    navigation.navigate('BookReader', {
      bookId: bookDetail.id,
      initialChapterOrder: chapter.order,
      initialLastReadPage: startPage,
    });
  };

  if (loading) {
    return (
      <LinearGradient colors={['#071426', '#0D1B2A', '#10243A']} style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#DCEBFA" />
        <Text style={styles.loadingText}>Loading book...</Text>
        {appAlert}
      </LinearGradient>
    );
  }

  // Экран ошибки только если данных нет вообще. Если фоновое обновление при возврате
  // на экран не удалось, продолжаем показывать уже загруженную книгу.
  if (!bookDetail) {
    return (
      <LinearGradient colors={['#081323', '#101C2D', '#17243A']} style={styles.centerContainer}>
        <Ionicons name="close-circle-outline" size={60} color="rgba(220,235,250,0.65)" />
        <Text style={styles.errorText}>{error || 'Failed to load book'}</Text>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Text style={styles.backButtonText}>Return</Text>
        </TouchableOpacity>
        {appAlert}
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#071426', '#0D1B2A', '#10243A']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
        <TouchableOpacity style={styles.goBackButton} onPress={() => navigation.goBack()} activeOpacity={0.8}>
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>

        <View style={styles.header}>
          <View style={styles.coverShadow}>
            {bookDetail.cover_url ? (
              <Image source={{ uri: bookDetail.cover_url }} style={styles.coverImage} />
            ) : (
              <View style={[styles.coverImage, styles.coverPlaceholder]}>
                <Ionicons name="book" size={50} color="rgba(220,235,250,0.65)" />
              </View>
            )}
          </View>
          <Text style={styles.title}>{bookDetail.title}</Text>
          <Text style={styles.author}>{bookDetail.authors || 'Author not specified'}</Text>

          <TouchableOpacity style={styles.continueButton} onPress={handleContinueReading} activeOpacity={0.82}>
            <LinearGradient colors={['#365F92', '#294A73']} style={styles.continueButtonGradient}>
              <Ionicons
                name={bookDetail.user_progress ? 'play' : 'play-outline'}
                size={20}
                color="#fff"
              />
              <Text style={styles.continueButtonText}>
                {bookDetail.user_progress
                  ? `Continue from chapter ${bookDetail.user_progress.last_read_chapter_order}`
                  : 'Start reading'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        <View style={styles.infoSection}>
          <Text style={styles.sectionTitle}>Description</Text>
          <Text style={styles.description}>{bookDetail.description || 'No description available.'}</Text>
        </View>

        <View style={styles.infoSection}>
          <Text style={styles.sectionTitle}>Chapters ({bookDetail.chapter_count})</Text>
          {bookDetail.chapters.map((chapter) => {
            const isLastRead = chapter.order === bookDetail.user_progress?.last_read_chapter_order;

            return (
              <TouchableOpacity
                key={chapter.id}
                style={[styles.chapterItem, isLastRead && styles.chapterItemActive]}
                onPress={() => handleChapterPress(chapter)}
                activeOpacity={0.75}
              >
                {isLastRead && (
                  <Ionicons name="eye-outline" size={18} color="#BBD7F5" style={styles.activeChapterIcon} />
                )}

                <Text style={styles.chapterOrder}>{chapter.order}.</Text>

                <Text style={[styles.chapterTitle, isLastRead && styles.chapterTitleActive]}>{chapter.title}</Text>

                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={isLastRead ? '#BBD7F5' : 'rgba(220,235,250,0.42)'}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {appAlert}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scrollContainer: {
    paddingBottom: 50,
    paddingHorizontal: 18,
  },
  goBackButton: {
    position: 'absolute',
    top: 50,
    left: 18,
    zIndex: 10,
    backgroundColor: 'rgba(9, 23, 41, 0.92)',
    borderRadius: 21,
    width: 42,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(173,205,243,0.13)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 6,
  },
  header: {
    alignItems: 'center',
    paddingTop: 100,
    marginBottom: 30,
  },
  coverShadow: {
    padding: 2,
    borderRadius: 15,
    backgroundColor: 'rgba(155, 193, 235, 0.25)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 15,
    elevation: 10,
  },
  coverImage: {
    width: 150,
    height: 220,
    borderRadius: 13,
  },
  coverPlaceholder: {
    backgroundColor: '#16263B',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  title: {
    fontSize: 25,
    fontWeight: '700',
    color: '#fff',
    textAlign: 'center',
    marginTop: 22,
    letterSpacing: 0.2,
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 4,
  },
  author: {
    fontSize: 15,
    color: 'rgba(215,226,240,0.72)',
    marginTop: 6,
    letterSpacing: 0.1,
  },
  infoSection: {
    backgroundColor: 'rgba(12, 28, 47, 0.88)',
    borderRadius: 15,
    padding: 16,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: 'rgba(155,189,228,0.10)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 5,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#F4F8FF',
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(149,180,219,0.10)',
    paddingBottom: 11,
    letterSpacing: 0.2,
  },
  description: {
    fontSize: 15,
    color: 'rgba(220,230,242,0.82)',
    lineHeight: 23,
  },
  chapterItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingVertical: 11,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(149,180,219,0.08)',
  },
  chapterOrder: {
    fontSize: 14,
    color: 'rgba(190,208,228,0.52)',
    marginRight: 11,
    minWidth: 22,
    fontWeight: '600',
  },
  chapterTitle: {
    flex: 1,
    fontSize: 15.5,
    color: 'rgba(238,244,250,0.88)',
    lineHeight: 21,
  },
  loadingText: {
    color: 'rgba(225,235,247,0.82)',
    marginTop: 15,
    fontSize: 16,
    letterSpacing: 0.1,
  },
  errorText: {
    color: '#EAF2FF',
    fontSize: 18,
    textAlign: 'center',
    marginTop: 15,
    marginBottom: 20,
    paddingHorizontal: 30,
    lineHeight: 25,
  },
  backButton: {
    backgroundColor: 'rgba(70,106,146,0.38)',
    paddingVertical: 11,
    paddingHorizontal: 30,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(170,203,240,0.14)',
  },
  backButtonText: {
    color: '#F4F8FF',
    fontSize: 16,
    fontWeight: '600',
  },
  continueButton: {
    marginTop: 25,
    borderRadius: 26,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    overflow: 'hidden',
  },
  continueButtonGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    paddingHorizontal: 28,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(184,214,246,0.18)',
  },
  continueButtonText: {
    color: '#fff',
    fontSize: 15.5,
    fontWeight: '700',
    marginLeft: 10,
    letterSpacing: 0.1,
  },
  chapterItemActive: {
    backgroundColor: 'rgba(66, 105, 149, 0.24)',
    paddingHorizontal: 10,
    marginHorizontal: -2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(136,180,228,0.16)',
  },
  chapterTitleActive: {
    fontWeight: '700',
    color: '#F5F9FF',
  },
  activeChapterIcon: {
    marginRight: 8,
  },
});

export default BookDetailScreen;