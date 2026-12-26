import React, { useContext, useRef, useEffect, useState, useCallback } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  Animated, 
  Dimensions, 
  FlatList, 
  Image, 
  Modal, 
  ActivityIndicator, 
  RefreshControl, 
  Pressable, 
  TouchableOpacity, 
  ListRenderItemInfo, 
} from 'react-native'; 
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs'; 
import type { RouteProp } from '@react-navigation/native'; 
import { useFocusEffect } from '@react-navigation/native'; 
import { Ionicons } from '@expo/vector-icons'; 
import { LinearGradient } from 'expo-linear-gradient'; 
import * as DocumentPicker from 'expo-document-picker'; 
import { BlurView } from 'expo-blur'; 
import { AuthContext } from '../contexts/AuthContext'; 
import { apiRequest } from '../services/apiService'; 
import { useSafeAreaInsets } from 'react-native-safe-area-context'; 

import { useAuth } from '../contexts/AuthContext'; 
import { useAppAlert } from '../components/AppAlert'; 
import ReadingStreakCard from '../components/ReadingStreakCard';
import {
  fetchReadingStreak,
  ReadingStreakSummary,
} from '../services/readingActivityService';

// Импорты ваших экранов 
import AIAssistantScreen from './AIAssistantScreen'; 
import DictionaryScreen from './DictionaryScreen'; 
import ProfileScreen from './ProfileScreen'; 

const { width } = Dimensions.get('window'); 


type IoniconName = keyof typeof Ionicons.glyphMap; 

interface UserProgress { 
  progress_percentage?: number; 
  last_read_chapter_order?: number; 
  last_read_page?: number; 
} 

interface Book { 
  id: number | string; 
  title: string; 
  authors?: string; 
  cover_url?: string | null; 
  genres?: string; 
  language?: string; 
  book_format?: string; 
  user_progress?: UserProgress | null; 
} 

interface BooksResponse { 
  results?: Book[]; 
  [key: string]: unknown; 
} 

interface AuthUser { 
  username?: string; 
  [key: string]: unknown; 
} 


// Экраны, на которые LibraryScreen делает navigate(), принадлежат родительскому 
// Stack Navigator (не этому Tab Navigator). Перегрузки описывают точные параметры 
// для каждого экрана: в Detail нужен только bookId, в Reader — номер главы и страница. 
interface LibraryNavigation { 
  navigate(screen: 'BookDetail', params: { bookId: Book['id'] }): void; 
  navigate( 
    screen: 'BookReader', 
    params: { 
      bookId: Book['id']; 
      initialChapterOrder: number; 
      initialLastReadPage: number; 
    } 
  ): void; 
  navigate(screen: 'Profile'): void;
}

type TabParamList = { 
  Library: undefined; 
  AIAssistant: undefined; 
  Dictionary: undefined; 
  Profile: undefined; 
}; 

const Tab = createBottomTabNavigator<TabParamList>(); 

const TABBAR_HEIGHT = 48; 
const BUTTON_SIZE = 56; 

// ============================================================ 
// КОМПОНЕНТЫ ДЛЯ ЭКРАНА БИБЛИОТЕКИ 
// ============================================================ 

interface InfoTagProps { 
  icon: IoniconName; 
  text?: string | null; 
} 

const InfoTag: React.FC<InfoTagProps> = ({ icon, text }) => { 
  if (!text || text.trim() === '') return null; 
  return ( 
    <View style={styles.tag}> 
      <Ionicons name={icon} size={12} color="rgba(255,255,255,0.8)" /> 
      <Text style={styles.tagText}>{text}</Text> 
    </View> 
  ); 
}; 

// ============================================================
// КОМПОНЕНТ ПРОГРЕССА ЗАГРУЗКИ
// ============================================================

interface UploadProgressOverlayProps {
  progress: number;
  fileName: string;
  bottomOffset: number;
}

const UploadProgressOverlay: React.FC<UploadProgressOverlayProps> = ({ progress, fileName, bottomOffset }) => {
  const animatedProgress = useRef(new Animated.Value(0)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(12)).current;

  useEffect(() => {
    const progressAnimation = Animated.timing(animatedProgress, {
      toValue: progress,
      duration: 250,
      useNativeDriver: false,
    });

    progressAnimation.start();

    return () => progressAnimation.stop();
  }, [progress, animatedProgress]);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
      Animated.spring(translateY, {
        toValue: 0,
        friction: 8,
        tension: 65,
        useNativeDriver: true,
      }),
    ]).start();
  }, [fadeAnim, translateY]);

  const progressWidth = animatedProgress.interpolate({
    inputRange: [0, 100],
    outputRange: ['0%', '100%'],
  });

  const isCompleted = progress >= 100;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.uploadingOverlay, { bottom: bottomOffset }]}
    >
      <Animated.View
        style={[
          styles.uploadProgressCard,
          isCompleted && styles.uploadProgressCardCompleted,
          {
            opacity: fadeAnim,
            transform: [{ translateY }],
          },
        ]}
      >
        <LinearGradient
          colors={isCompleted ? ['#193C3C', '#102D36'] : ['#1B3554', '#10243A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.uploadProgressContent}
        >
          <View style={styles.uploadProgressHeader}>
            <View style={[styles.uploadProgressIcon, isCompleted && styles.uploadProgressIconCompleted]}>
              <Ionicons
                name={isCompleted ? 'checkmark' : 'cloud-upload-outline'}
                size={20}
                color={isCompleted ? '#75E5A2' : '#A9CCFF'}
              />
            </View>

            <View style={styles.uploadProgressInfo}>
              <Text style={styles.uploadProgressTitle}>
                {isCompleted ? 'Book added successfully' : 'Uploading book'}
              </Text>

              <Text style={styles.uploadProgressFile} numberOfLines={1} ellipsizeMode="middle">
                {fileName}
              </Text>
            </View>

            <Text style={[styles.uploadProgressPercent, isCompleted && styles.uploadProgressPercentCompleted]}>
              {progress}%
            </Text>
          </View>

          <View style={styles.uploadProgressTrack}>
            <Animated.View style={[styles.uploadProgressFill, { width: progressWidth }]}>
              <LinearGradient
                colors={isCompleted ? ['#55D98A', '#8AF0B0'] : ['#5B9BEB', '#91C5FF']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.uploadProgressGradient}
              />
            </Animated.View>
          </View>

          <View style={styles.uploadProgressFooter}>
            <Text style={[styles.uploadProgressStatus, isCompleted && styles.uploadProgressStatusCompleted]}>
              {isCompleted
                ? 'The book is now in your library'
                : progress >= 99
                  ? 'Processing on server...'
                  : 'Uploading to your library...'}
            </Text>

            {isCompleted ? (
              <Ionicons name="checkmark-circle" size={17} color="#75E5A2" />
            ) : (
              <ActivityIndicator size="small" color="#8EBBEE" />
            )}
          </View>
        </LinearGradient>
      </Animated.View>
    </View>
  );
};

interface BookItemProps { 
  item: Book; 
  index: number; 
  onPress: (item: Book) => void; // тап по карточке -> экран глав (BookDetail) 
  onContinue: (item: Book) => void; // кнопка ▶ -> читалка (BookReader) 
  onRequestDelete: (item: Book) => void; 
} 

const BookItem: React.FC<BookItemProps> = ({ item, index, onPress, onContinue, onRequestDelete }) => {
  const fadeAnim = useRef(new Animated.Value(0)).current; 
  const slideAnim = useRef(new Animated.Value(30)).current; 
  const scaleAnim = useRef(new Animated.Value(1)).current; 
  const rowRef = useRef<any>(null); 

  const progressPercentage = item.user_progress?.progress_percentage || 0; 
  const isCompleted = progressPercentage >= 100; 
  const isNew = !item.user_progress; 

  useEffect(() => { 
    Animated.parallel([ 
      Animated.timing(fadeAnim, { toValue: 1, duration: 400, delay: index * 100, useNativeDriver: true }), 
      Animated.timing(slideAnim, { toValue: 0, duration: 400, delay: index * 100, useNativeDriver: true }), 
    ]).start(); 
  }, [fadeAnim, slideAnim, index]); 

  const confirmDelete = () => { 
    rowRef.current?.close(); 
    onRequestDelete(item); 
  }; 

  const handlePressIn = () => Animated.spring(scaleAnim, { toValue: 0.97, useNativeDriver: true }).start(); 
  const handlePressOut = () => 
    Animated.spring(scaleAnim, { toValue: 1, friction: 5, tension: 40, useNativeDriver: true }).start(); 

  const renderRightActions = () => ( 
    <TouchableOpacity onPress={confirmDelete} style={styles.deleteAction}> 
      <Ionicons name="trash-outline" size={24} color="#fff" /> 
    </TouchableOpacity> 
  ); 

  const firstGenre = item.genres?.split(',')[0].trim(); 

  return ( 
    <Animated.View 
      style={[ 
        { opacity: fadeAnim, transform: [{ translateY: slideAnim }, { scale: scaleAnim }] }, 
        styles.bookItemShadow, 
      ]} 
    > 
      <Swipeable ref={rowRef} renderRightActions={renderRightActions} overshootRight={false} rightThreshold={60}> 
        <Pressable onPressIn={handlePressIn} onPressOut={handlePressOut} onPress={() => onPress(item)}> 
          <LinearGradient colors={['rgba(91, 139, 210, 0.55)', 'rgba(41, 71, 111, 0.25)']} style={styles.bookItemBorder}> 
            <LinearGradient colors={['#16263B', '#0D1A2B']} style={styles.bookItem}> 
              <View style={styles.bookCover}> 
                {isNew && ( 
                  <View style={styles.newBadge}> 
                    <Text style={styles.newBadgeText}>NEW</Text> 
                  </View> 
                )} 
                {item.cover_url ? ( 
                  <Image source={{ uri: item.cover_url }} style={styles.bookCoverImage} /> 
                ) : ( 
                  <View style={styles.bookCoverPlaceholder}> 
                    <Ionicons name="book" size={30} color="rgba(255,255,255,0.7)" /> 
                  </View> 
                )} 
              </View> 
              <View style={styles.bookInfo}> 
                <Text style={styles.bookTitle} numberOfLines={2}> 
                  {item.title} 
                </Text> 
                <Text style={styles.bookAuthor} numberOfLines={1}> 
                  {item.authors || 'Unknown author'} 
                </Text> 
                <View style={styles.tagsContainer}> 
                  <InfoTag icon="cube-outline" text={item.book_format} /> 
                  <InfoTag icon="globe-outline" text={item.language?.toUpperCase()} /> 
                  <InfoTag icon="pricetag-outline" text={firstGenre} /> 
                </View> 
                {item.user_progress && ( 
                  <View style={styles.progressContainer}> 
                    <View style={styles.progressBar}> 
                      <View 
                        style={[ 
                          styles.progressFill, 
                          isCompleted && styles.progressFillCompleted, 
                          { width: `${progressPercentage}%` }, 
                        ]} 
                      /> 
                    </View> 
                    <Text style={styles.progressText}>{`${Math.round(progressPercentage)}%`}</Text> 
                  </View> 
                )} 
              </View> 
              {/* Кнопка «Продолжить»: вложенный TouchableOpacity перехватывает свой тап, 
                  поэтому тап по ▶ не срабатывает как тап по карточке. */} 
              <TouchableOpacity 
                onPress={() => onContinue(item)} 
                style={styles.continueButton} 
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }} 
                accessibilityLabel={item.user_progress ? 'Continue reading' : 'Start reading'} 
                activeOpacity={0.8}
              > 
                <Ionicons 
                  name={item.user_progress ? 'play' : 'play-outline'} 
                  size={21} 
                  color="#fff" 
                /> 
              </TouchableOpacity> 
            </LinearGradient> 
          </LinearGradient> 
        </Pressable> 
      </Swipeable> 
    </Animated.View> 
  ); 
}; 

// ============================================================ 
// LibraryScreen (бывший HomeContent) 
// ============================================================ 

interface LibraryScreenProps { 
  // navigation типизирован свободно, т.к. 'BookReader'/'BookDetail' 
  // принадлежат родительскому Stack Navigator, которого нет в этом файле. 
  navigation: LibraryNavigation; 
} 

function LibraryScreen({ navigation }: LibraryScreenProps) { 
  const { user } = useAuth(); 
  const { showAppAlert, appAlert } = useAppAlert(); 
  const [books, setBooks] = useState<Book[]>([]); 
  const [loading, setLoading] = useState<boolean>(true); 
  const [uploading, setUploading] = useState<boolean>(false); 
  const [uploadProgress, setUploadProgress] = useState<number>(0);
  const [uploadFileName, setUploadFileName] = useState<string>('');
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [readingStreak, setReadingStreak] = useState<ReadingStreakSummary | null>(null);
  const [streakLoading, setStreakLoading] = useState<boolean>(true);
  const insets = useSafeAreaInsets(); 

  const fetchStreak = useCallback(async () => {
    try {
      setStreakLoading(true);
      const streakData = await fetchReadingStreak();
      setReadingStreak(streakData);
    } catch (error) {
      console.warn('Failed to load reading streak:', error);
    } finally {
      setStreakLoading(false);
    }
  }, []);

  const fetchBooks = useCallback(async () => { 
    try { 
      setLoading(true); 
      const data = await apiRequest<BooksResponse>('/books/', 'GET'); 
      setBooks(data?.results && Array.isArray(data.results) ? data.results : []); 
    } catch (error: any) { 
      showAppAlert({ 
        title: 'Error', 
        message: error?.message || 'Failed to load book list', 
        type: 'error', 
      }); 
    } finally { 
      setLoading(false); 
    } 
  }, [showAppAlert]); 

  useFocusEffect( 
    useCallback(() => { 
      fetchBooks(); 
      fetchStreak();
    }, [fetchBooks, fetchStreak]) 
  ); 

  // Тап по карточке -> всегда экран глав. 
  const handleOpenDetails = useCallback( 
    (book: Book) => { 
      navigation.navigate('BookDetail', { bookId: book.id }); 
    }, 
    [navigation] 
  ); 

  // Кнопка ▶ -> читалка на сохранённой позиции (для новой книги: глава 1, страница 1). 
  const handleContinue = useCallback( 
    (book: Book) => { 
      navigation.navigate('BookReader', { 
        bookId: book.id, 
        initialChapterOrder: book.user_progress?.last_read_chapter_order ?? 1, 
        initialLastReadPage: book.user_progress?.last_read_page ?? 1, 
      }); 
    }, 
    [navigation] 
  ); 

  const handleUploadBook = async () => { 
    setShowUploadModal(false); 
    try { 
      const result = await DocumentPicker.getDocumentAsync({ 
        type: ['*/*'], 
        copyToCacheDirectory: true, 
      }); 
      if (result.canceled || !result.assets) return; 
      const file = result.assets[0]; 
      const allowedExtensions = [".fb2", ".epub", ".zip"]; 

      const fileName = file.name.toLowerCase(); 

      const isSupported = allowedExtensions.some(ext => 
          fileName.endsWith(ext) 
      ); 

      if (!isSupported) { 
          showAppAlert({ 
            title: 'Unsupported file', 
            message: 'Supported formats: FB2, EPUB, ZIP.', 
            type: 'warning', 
          }); 
          return; 
      } 

      setUploadFileName(file.name);
      setUploadProgress(0);
      setUploading(true);

      const formData = new FormData(); 
      formData.append('file', { 
        uri: file.uri, 
        name: file.name, 
        type: file.mimeType || 'application/octet-stream', 
      } as any); 

      await apiRequest<{ message?: string }>(
        '/books/upload/',
        'POST',
        formData,
        {},
        true,
        (progress) => setUploadProgress(progress)
      );

      await fetchBooks();

      // Показываем завершённое состояние перед закрытием панели.
      await new Promise(resolve => setTimeout(resolve, 1500));

    } catch (error: any) { 
      showAppAlert({ 
        title: 'Loading error', 
        message: error?.message || 'An error occurred.', 
        type: 'error', 
      }); 
    } finally { 
      setUploading(false);
      setUploadProgress(0);
      setUploadFileName('');
    } 
  }; 

  const handleDeleteBook = async (bookId: Book['id']) => { 
    try { 
      await apiRequest(`/books/${bookId}/`, 'DELETE'); 
      setBooks((prevBooks) => prevBooks.filter((book) => book.id !== bookId)); 
    } catch (error: any) { 
      showAppAlert({ 
        title: 'Deletion error', 
        message: error?.message || 'Failed to delete book.', 
        type: 'error', 
      }); 
    } 
  }; 

  const handleRequestDelete = (book: Book) => { 
    showAppAlert({ 
      title: 'Deletion confirmation', 
      message: `Are you sure you want to delete the book: "${book.title}"?`, 
      type: 'warning', 
      buttons: [ 
        { text: 'Cancel', style: 'cancel' }, 
        { text: 'Delete', style: 'destructive', onPress: () => handleDeleteBook(book.id) }, 
      ], 
    }); 
  }; 

  const renderListContent = () => { 
    if (loading && books.length === 0) { 
      return ( 
        <View style={styles.centeredContainer}> 
          <ActivityIndicator size="large" color="#fff" /> 
          <Text style={styles.centeredText}>Loading library...</Text> 
        </View> 
      ); 
    } 
    if (!loading && books.length === 0) { 
      return ( 
        <View style={styles.centeredContainer}> 
          <Ionicons name="library-outline" size={60} color="rgba(255,255,255,0.5)" /> 
          <Text style={styles.emptyTitle}>Your library is empty</Text> 
          <Text style={styles.emptySubtitle}>Upload the book to start reading</Text> 
          <TouchableOpacity style={styles.uploadButton} onPress={() => setShowUploadModal(true)}> 
            <Ionicons name="add" size={24} color="#0D1B2A" /> 
            <Text style={styles.uploadButtonText}>Upload a book</Text> 
          </TouchableOpacity> 
        </View> 
      ); 
    } 
    return ( 
      <FlatList<Book> 
        data={books} 
        renderItem={({ item, index }: ListRenderItemInfo<Book>) => ( 
          <BookItem 
            item={item} 
            index={index} 
            onPress={handleOpenDetails} 
            onContinue={handleContinue} 
            onRequestDelete={handleRequestDelete} 
          /> 
        )} 
        keyExtractor={(item) => item.id.toString()} 
        contentContainerStyle={{ paddingBottom: TABBAR_HEIGHT + insets.bottom + 20, paddingTop: 10 }} 
        showsVerticalScrollIndicator={false} 
        refreshControl={<RefreshControl refreshing={loading} onRefresh={fetchBooks} tintColor="#fff" />} 
      /> 
    ); 
  }; 

  return ( 
    <GestureHandlerRootView style={{ flex: 1 }}> 
      <LinearGradient colors={['#071426', '#0D1B2A', '#10243A']} style={styles.container}> 
        <View style={styles.header}> 
          <LinearGradient colors={['#294A73', '#162B47']} style={styles.logoCircle}> 
            <Text style={styles.logoIcon}>📖</Text> 
          </LinearGradient> 
          <View style={styles.headerTextBlock}> 
            <Text style={styles.title}>BookLingo</Text> 
          </View> 
          <Text style={styles.subtitle}>Hello, {user?.username || 'reader'}!</Text> 
          <LinearGradient 
            colors={['rgba(255,255,255,0)', 'rgba(170,205,255,0.9)', 'rgba(255,255,255,0)']} 
            start={{ x: 0, y: 0 }} 
            end={{ x: 1, y: 0 }} 
            style={styles.subtitleUnderline} 
          /> 
        </View> 
        <ReadingStreakCard
          streak={readingStreak}
          loading={streakLoading}
          onPress={() => navigation.navigate('Profile')}
        />
        <View style={styles.listContainer}> 
          <View style={styles.booksHeader}> 
            <Text style={styles.booksTitle}>My Library</Text> 
            <TouchableOpacity style={styles.addButtonShadow} onPress={() => setShowUploadModal(true)} activeOpacity={0.8}> 
              <LinearGradient colors={['#D9E4F2', '#91A9C4']} style={styles.addButton}> 
                <Ionicons name="add" size={28} color="#10243A" /> 
              </LinearGradient> 
            </TouchableOpacity> 
          </View> 
          {renderListContent()} 
        </View> 
        <Modal 
          visible={showUploadModal} 
          transparent 
          animationType="fade" 
          onRequestClose={() => setShowUploadModal(false)} 
        > 
          <BlurView intensity={50} tint="dark" style={styles.modalOverlay}> 
            <View style={styles.modalContent}> 
              <Text style={styles.modalTitle}>Download the book</Text> 
              <Text style={styles.modalSubtitle}>Supported formats: FB2, EPUB, ZIP.</Text> 
              <TouchableOpacity style={styles.modalButton} onPress={handleUploadBook}> 
                <Ionicons name="document-attach-outline" size={20} color="#fff" /> 
                <Text style={styles.modalButtonText}>Select file</Text> 
              </TouchableOpacity> 
              <TouchableOpacity style={styles.modalCancelButton} onPress={() => setShowUploadModal(false)}> 
                <Text style={styles.modalCancelButtonText}>Cancel</Text> 
              </TouchableOpacity> 
            </View> 
          </BlurView> 
        </Modal> 

        {appAlert} 

        {uploading && (
          <UploadProgressOverlay
            progress={uploadProgress}
            fileName={uploadFileName}
            bottomOffset={TABBAR_HEIGHT + insets.bottom + 24}
          />
        )}
      </LinearGradient> 
    </GestureHandlerRootView> 
  ); 
} 

// ============================================================ 
// ОСНОВНОЙ ЭКСПОРТИРУЕМЫЙ КОМПОНЕНТ: НАВИГАТОР С ВКЛАДКАМИ 
// ============================================================ 

function MainTabs() { 
  const insets = useSafeAreaInsets(); 

  return ( 
    <Tab.Navigator 
      screenOptions={({ route }: { route: RouteProp<TabParamList, keyof TabParamList> }) => ({ 
        headerShown: false, 
        tabBarShowLabel: false, 
        tabBarStyle: [ 
          styles.tabBar, 
          { 
            height: TABBAR_HEIGHT + insets.bottom, 
            paddingBottom: insets.bottom, 
            borderTopLeftRadius: 14, 
            borderTopRightRadius: 14, 
          }, 
        ], 
        tabBarIcon: ({ focused, color }: { focused: boolean; color: string }) => { 
          const icons: Record<keyof TabParamList, IoniconName> = { 
            Library: 'home', 
            AIAssistant: 'sparkles', 
            Dictionary: 'book', 
            Profile: 'person-circle', 
          }; 
          const outlineIcons: Record<keyof TabParamList, IoniconName> = { 
            Library: 'home-outline', 
            AIAssistant: 'sparkles-outline', 
            Dictionary: 'book-outline', 
            Profile: 'person-circle-outline', 
          }; 
          const routeName = route.name as keyof TabParamList; 
          const iconName = focused ? icons[routeName] : outlineIcons[routeName]; 
          return ( 
            <View 
              style={[ 
                styles.tabIconContainer, 
                focused && styles.tabIconContainerActive, 
                { marginTop: -((BUTTON_SIZE - TABBAR_HEIGHT) / 2) }, 
              ]} 
            > 
              <Ionicons name={iconName} size={focused ? 28 : 26} color={color} /> 
            </View> 
          ); 
        }, 
        tabBarActiveTintColor: '#fff', 
        tabBarInactiveTintColor: 'rgba(255,255,255,0.7)', 
      })} 
    > 
      {/* Здесь мы определяем все наши экраны, которые будут иметь нижний таб-бар. */} 
      {/* Имена теперь чистые и уникальные в рамках этого навигатора. */} 
      <Tab.Screen name="Library" component={LibraryScreen as unknown as React.ComponentType} /> 
      <Tab.Screen name="AIAssistant" component={AIAssistantScreen} /> 
      <Tab.Screen name="Dictionary" component={DictionaryScreen} /> 
      <Tab.Screen name="Profile" component={ProfileScreen} /> 
    </Tab.Navigator> 
  ); 
} 

export default MainTabs; 

// --- Стили --- 
const styles = StyleSheet.create({ 
  container: { flex: 1 }, 
  header: { alignItems: 'center', paddingTop: 60, paddingBottom: 25, borderBottomWidth: 1, borderBottomColor: 'rgba(142, 176, 216, 0.12)' }, 
  logoCircle: { width: 80, height: 80, borderRadius: 40, justifyContent: 'center', alignItems: 'center', marginBottom: 15, borderWidth: 1, borderColor: 'rgba(180, 210, 245, 0.25)', elevation: 10, shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35, shadowRadius: 8 }, 
  logoIcon: { fontSize: 40 }, 
  headerTextBlock: { backgroundColor: 'rgba(255,255,255,0.045)', paddingHorizontal: 26, paddingVertical: 6, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' }, 
  title: { fontSize: 27, fontWeight: 'bold', color: '#fff', letterSpacing: 1.5, textShadowColor: 'rgba(0,0,0,0.4)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 }, 
  subtitle: { fontSize: 17, color: 'rgba(226, 235, 248, 0.8)', letterSpacing: 0.2 }, 
  subtitleUnderline: { height: 2, width: 72, marginTop: 7, borderRadius: 1, opacity: 0.9 }, 
  listContainer: { flex: 1, paddingHorizontal: 18 }, 
  booksHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 20, paddingBottom: 14, marginBottom: 4, borderBottomWidth: 1, borderBottomColor: 'rgba(149, 180, 219, 0.1)' }, 
  booksTitle: { fontSize: 25, fontWeight: '700', color: '#fff', letterSpacing: 0.4, textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 }, 
  addButtonShadow: { shadowColor: '#000', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.35, shadowRadius: 7, elevation: 10, borderRadius: 25 }, 
  addButton: { width: 50, height: 50, borderRadius: 25, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }, 
  bookItemShadow: { marginBottom: 14, shadowColor: '#000', shadowOffset: { width: 0, height: 7 }, shadowOpacity: 0.28, shadowRadius: 9, elevation: 8 }, 
  bookItemBorder: { borderRadius: 16, padding: 1 }, 
  bookItem: { flexDirection: 'row', borderRadius: 15, padding: 14, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.055)' }, 
  bookCover: { width: 64, height: 94, borderRadius: 9, marginRight: 15, overflow: 'visible', backgroundColor: 'rgba(0, 0, 0, 0.25)', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.35, shadowRadius: 5, elevation: 4 }, 
  bookCoverImage: { width: '100%', height: '100%', borderRadius: 9 }, 
  bookCoverPlaceholder: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center', borderRadius: 9, backgroundColor: 'rgba(255,255,255,0.035)' }, 
  bookInfo: { flex: 1, alignSelf: 'stretch', justifyContent: 'center' }, 
  bookTitle: { fontSize: 17, fontWeight: '700', color: '#fff', marginBottom: 3, letterSpacing: 0.1 }, 
  bookAuthor: { fontSize: 13, color: 'rgba(215, 226, 240, 0.7)', letterSpacing: 0.1 }, 
  tagsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 9 }, 
  tag: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(144, 176, 214, 0.10)', borderRadius: 9, paddingVertical: 4, paddingHorizontal: 7, borderWidth: 1, borderColor: 'rgba(167, 198, 234, 0.08)' }, 
  tagText: { color: 'rgba(224, 233, 245, 0.82)', fontSize: 10.5, fontWeight: '600', marginLeft: 4, textTransform: 'capitalize', letterSpacing: 0.15 }, 
  progressContainer: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto' }, 
  progressBar: { flex: 1, height: 7, backgroundColor: 'rgba(255,255,255,0.075)', borderRadius: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.07)', overflow: 'hidden' }, 
  progressFill: { height: '100%', backgroundColor: '#6FA8FF', borderRadius: 3 }, 
  progressFillCompleted: { backgroundColor: '#55D98A' }, 
  progressText: { color: '#EAF2FF', fontSize: 11, fontWeight: '700', minWidth: 32, textAlign: 'right' }, 
  newBadge: { position: 'absolute', top: -7, right: -8, backgroundColor: '#3F6FAE', borderRadius: 8, paddingHorizontal: 7, paddingVertical: 3, zIndex: 1, transform: [{ rotate: '8deg' }], elevation: 5, shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 3, shadowOffset: { width: 1, height: 2 }, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }, 
  newBadgeText: { color: '#fff', fontSize: 10, fontWeight: 'bold', letterSpacing: 0.5 }, 
  deleteAction: { backgroundColor: '#B83C4A', justifyContent: 'center', alignItems: 'center', flex: 1, borderRadius: 15, marginLeft: 4 }, 
  centeredContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 40 }, 
  centeredText: { color: 'rgba(235,242,250,0.85)', fontSize: 16, marginTop: 10 }, 
  emptyTitle: { fontSize: 21, fontWeight: '700', color: '#fff', marginTop: 20, marginBottom: 10, textAlign: 'center', letterSpacing: 0.2 }, 
  emptySubtitle: { fontSize: 15, color: 'rgba(208,222,239,0.65)', textAlign: 'center', marginBottom: 30, lineHeight: 21 }, 
  uploadButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E5EDF7', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 25, shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.25, shadowRadius: 5, elevation: 6 }, 
  uploadButtonText: { color: '#18304D', fontSize: 16, fontWeight: '700', marginLeft: 8 }, 
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center' }, 
  modalContent: { backgroundColor: 'rgba(15, 29, 47, 0.97)', borderRadius: 22, padding: 30, width: width * 0.85, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(155, 189, 228, 0.16)', shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.4, shadowRadius: 18, elevation: 12 }, 
  modalTitle: { fontSize: 20, fontWeight: '700', color: '#F4F8FF', marginBottom: 10 }, 
  modalSubtitle: { fontSize: 14, color: 'rgba(215,226,240,0.68)', textAlign: 'center', marginBottom: 30, lineHeight: 20 }, 
  modalButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#294F7C', paddingVertical: 15, borderRadius: 12, justifyContent: 'center', width: '100%', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' }, 
  modalButtonText: { color: '#fff', fontSize: 16, fontWeight: '600', marginLeft: 10 }, 
  modalCancelButton: { paddingVertical: 15 }, 
  modalCancelButtonText: { color: 'rgba(214,225,239,0.68)', fontSize: 16 }, 
  uploadingOverlay: { position: 'absolute', left: 0, right: 0, alignItems: 'center', backgroundColor: 'transparent', zIndex: 20, elevation: 20 },
  uploadProgressCard: { width: '90%', maxWidth: 350, borderRadius: 17, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(145, 184, 231, 0.25)', shadowColor: '#000', shadowOffset: { width: 0, height: 5 }, shadowOpacity: 0.25, shadowRadius: 12, elevation: 9 },
  uploadProgressCardCompleted: { borderColor: 'rgba(117, 229, 162, 0.38)' },
  uploadProgressContent: { paddingHorizontal: 16, paddingVertical: 15 },
  uploadProgressHeader: { flexDirection: 'row', alignItems: 'center' },
  uploadProgressIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(111, 168, 255, 0.12)', borderWidth: 1, borderColor: 'rgba(145, 197, 255, 0.16)', justifyContent: 'center', alignItems: 'center', marginRight: 11 },
  uploadProgressIconCompleted: { backgroundColor: 'rgba(85, 217, 138, 0.12)', borderColor: 'rgba(85, 217, 138, 0.25)' },
  uploadProgressInfo: { flex: 1, justifyContent: 'center', marginRight: 8 },
  uploadProgressTitle: { color: '#F2F6FC', fontSize: 13.5, fontWeight: '700', letterSpacing: 0.15 },
  uploadProgressFile: { color: 'rgba(207, 222, 242, 0.62)', fontSize: 10.5, marginTop: 4 },
  uploadProgressPercent: { color: '#C5DEFF', fontSize: 17, fontWeight: '800', fontVariant: ['tabular-nums'] },
  uploadProgressPercentCompleted: { color: '#75E5A2' },
  uploadProgressTrack: { height: 6, backgroundColor: 'rgba(255,255,255,0.085)', borderRadius: 5, overflow: 'hidden', marginTop: 15 },
  uploadProgressFill: { height: '100%', borderRadius: 5, overflow: 'hidden' },
  uploadProgressGradient: { flex: 1, borderRadius: 5 },
  uploadProgressFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 11 },
  uploadProgressStatus: { color: 'rgba(205, 221, 242, 0.62)', fontSize: 10.5, flex: 1 },
  uploadProgressStatusCompleted: { color: 'rgba(159, 229, 185, 0.9)' },
  tabBar: { position: 'absolute', bottom: 12, left: 12, right: 12, backgroundColor: 'rgba(8, 20, 38, 0.96)', borderTopWidth: 1, borderTopColor: 'rgba(151, 186, 229, 0.10)', elevation: 12, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.2, shadowRadius: 8 }, 
  tabIconContainer: { width: BUTTON_SIZE, height: BUTTON_SIZE, borderRadius: BUTTON_SIZE / 2, justifyContent: 'center', alignItems: 'center', backgroundColor: 'transparent', alignSelf: 'center' }, 
  tabIconContainerActive: { backgroundColor: 'rgba(125,166,218,0.14)', borderWidth: 1, borderColor: 'rgba(173,205,243,0.10)' }, 
  continueButton: { width: 46, height: 46, borderRadius: 23, marginLeft: 10, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(82, 126, 181, 0.32)', borderWidth: 1, borderColor: 'rgba(176, 209, 245, 0.22)', shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.3, shadowRadius: 5, elevation: 5 }, 
});