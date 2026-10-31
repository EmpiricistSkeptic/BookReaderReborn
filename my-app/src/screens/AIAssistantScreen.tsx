import React, { useState, useCallback, memo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Modal,
  ScrollView,
  ListRenderItemInfo,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  getConversations,
  createConversation,
  deleteConversation,
  Conversation,
} from '../services/conversationService';

import { useAppAlert } from '../components/AppAlert';

// --- ЭТАП 1. ТИПЫ И ENUM ---
export enum ConversationMode {
  DEFAULT = 'default',
  GRAMMAR = 'grammar',
  VOCABULARY = 'vocabulary',
  ROLEPLAY = 'roleplay',
  CONVERSATION = 'conversation',
  WRITING = 'writing',
}



// --- ЭТАП 2. МЕТАДАННЫЕ РЕЖИМОВ (MODE_INFO) ---
export interface ModeConfig {
  title: string;
  icon: keyof typeof Ionicons.glyphMap;
  colors: [string, string];
  description: string;
}

export const MODE_INFO: Record<ConversationMode, ModeConfig> = {
  [ConversationMode.DEFAULT]: {
    title: 'General Tutor',
    icon: 'school-outline',
    colors: ['#587FB2', '#426A9A'],
    description: 'Ask anything about languages and get instant explanations.',
  },
  [ConversationMode.GRAMMAR]: {
    title: 'Grammar Lab',
    icon: 'library-outline',
    colors: ['#7187B8', '#526A9A'],
    description: 'Master grammar step by step with clear explanations.',
  },
  [ConversationMode.VOCABULARY]: {
    title: 'Vocabulary Builder',
    icon: 'book-outline',
    colors: ['#5D899D', '#416C7E'],
    description: 'Expand your word stock and learn phrases naturally.',
  },
  [ConversationMode.ROLEPLAY]: {
    title: 'Role Play',
    icon: 'people-outline',
    colors: ['#7185A8', '#53667F'],
    description: 'Practice real-life situations and spoken confidence.',
  },
  [ConversationMode.CONVERSATION]: {
    title: 'Conversation Club',
    icon: 'chatbubbles-outline',
    colors: ['#568D8B', '#3B6D6A'],
    description: 'Improve fluency through natural dialogue practice.',
  },
  [ConversationMode.WRITING]: {
    title: 'Writing Coach',
    icon: 'create-outline',
    colors: ['#7789AF', '#596B8C'],
    description: 'Receive detailed feedback on texts, essays, and emails.',
  },
};

interface ConversationItemProps {
  item: Conversation;
  onPress: (id: number | string) => void;
  onDelete: () => void;
}

interface AIAssistantScreenProps {
  navigation: {
    navigate: (screen: string, params?: Record<string, any>) => void;
    [key: string]: any;
  };
}

// --- ЭТАП 3, 4 & 10. КАРТОЧКА ДИАЛОГА ---
const ConversationItem: React.FC<ConversationItemProps> = memo(({ item, onPress, onDelete }) => {
  const modeInfo = MODE_INFO[item.mode] || MODE_INFO[ConversationMode.DEFAULT];

  // Вспомогательная функция для получения текста сообщения
  const getLastMessageText = () => {
    if (item.last_message && item.last_message.text) {
      return item.last_message.text;
    }
    return item.messages_count ? `${item.messages_count} messages` : 'No messages yet';
  };

  const renderRightActions = () => {
    return (
      <TouchableOpacity onPress={onDelete} style={styles.deleteButton} activeOpacity={0.8}>
        <Ionicons name="trash-outline" size={24} color="#F4D9DC" />
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.itemOuterContainer}>
      <Swipeable renderRightActions={renderRightActions} overshootRight={false}>
        <TouchableOpacity
          style={styles.itemContainer}
          onPress={() => onPress(item.id)}
          activeOpacity={0.7}
        >
          {/* Иконка и градиент в зависимости от режима */}
          <LinearGradient colors={modeInfo.colors} style={styles.itemIcon}>
            <Ionicons name={modeInfo.icon} size={22} color="#F4F8FF" />
          </LinearGradient>

          <View style={styles.itemContent}>
            {/* Тег с названием режима */}
            <Text style={[styles.itemModeTag, { color: modeInfo.colors[0] }]}>
              {modeInfo.title}
            </Text>

            {/* Название диалога */}
            <Text style={styles.itemTitle} numberOfLines={1}>
              {item.title || `Dialogue #${item.id}`}
            </Text>

            {/* Подзаголовок: Последнее сообщение или количество */}
            <Text style={styles.itemSubtitle} numberOfLines={1}>
              {getLastMessageText()}
            </Text>
          </View>

          <View style={styles.itemArrow}>
            <Ionicons name="chevron-forward" size={18} color="rgba(220,235,250,0.42)" />
          </View>
        </TouchableOpacity>
      </Swipeable>
    </View>
  );
});

// --- ГЛАВНЫЙ ЭКРАН AIAssistantScreen ---
export default function AIAssistantScreen({ navigation }: AIAssistantScreenProps) {
  const insets = useSafeAreaInsets();
  const { showAppAlert, appAlert } = useAppAlert();

  // Состояния
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [hasNextPage, setHasNextPage] = useState<boolean>(false);
  const [isMoreLoading, setIsMoreLoading] = useState<boolean>(false);

  // Модальное окно выбора режима
  const [isModeModalVisible, setIsModeModalVisible] = useState<boolean>(false);
  const [isCreating, setIsCreating] = useState<boolean>(false);

  // Функция загрузки
  const loadConversations = async (page = 1) => {
    if (page > 1 && isMoreLoading) return;
    if (page === 1) setLoading(true);
    else setIsMoreLoading(true);

    try {
      const data = await getConversations(page);
      if (!data) {
        throw new Error("Empty response from getConversations");
      }

      if (data && Array.isArray(data.results)) {
        setConversations((prev) => {
          if (page === 1) return data.results;
          const existingIds = new Set(prev.map((item) => item.id));
          const newItems = data.results.filter((item) => !existingIds.has(item.id));
          return [...prev, ...newItems];
        });

        setHasNextPage(data.next !== null);
        setCurrentPage(page);
      } else {
        if (page === 1) setConversations([]);
        setHasNextPage(false);
      }
    } catch (error) {
      console.error('Error loading dialogs:', error);
      showAppAlert({
        title: 'Error',
        message: 'Failed to load dialogues.',
        type: 'error',
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
      setIsMoreLoading(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      loadConversations(1);
    }, [])
  );

  const handleRefresh = () => {
    setRefreshing(true);
    loadConversations(1);
  };

  const handleLoadMore = () => {
    if (hasNextPage && !isMoreLoading && !loading) {
      loadConversations(currentPage + 1);
    }
  };

  // ЭТАП 5 & 6. СОЗДАНИЕ ДИАЛОГА С ВЫБРАННЫМ РЕЖИМОМ
  const handleSelectModeAndCreate = async (mode: ConversationMode) => {
    setIsCreating(true);
    try {
      // Отправляем выбранный режим в функцию сервиса
      const newConversation = await createConversation(mode);
      if (!newConversation) {
        throw new Error("Empty response from createConversation");
      }
      setIsModeModalVisible(false);
      navigation.navigate('Conversation', { conversationId: newConversation.id });
    } catch (error) {
      console.error('Error creating dialog:', error);
      showAppAlert({
        title: 'Error',
        message: 'Failed to create conversation in this mode.',
        type: 'error',
      });
    } finally {
      setIsCreating(false);
    }
  };

  const handleDelete = (conversationId: number | string) => {
    showAppAlert({
      title: 'Delete dialogue?',
      message: 'This action cannot be undone.',
      type: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteConversation(conversationId);
              setConversations((prev) => prev.filter((c) => c.id !== conversationId));
            } catch (error) {
              console.error('Error deleting dialog:', error);
              showAppAlert({
                title: 'Error',
                message: 'Failed to delete dialog. Try again.',
                type: 'error',
              });
            }
          },
        },
      ],
    });
  };

  if (loading && conversations.length === 0) {
    return (
      <LinearGradient colors={['#071426', '#0D1B2A', '#10243A']} style={styles.centered}>
        <ActivityIndicator size="large" color="#AFC9E6" />
        {appAlert}
      </LinearGradient>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <LinearGradient colors={['#071426', '#0D1B2A', '#10243A']} style={styles.container}>
        {/* ЭТАП 9. ХЕДЕР (AI Teacher) */}
        <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
          <LinearGradient
            colors={[
              'rgba(38,66,102,0.68)',
              'rgba(15,29,47,0.96)',
            ]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.headerCard}
          >
            <View style={styles.headerTopRow}>
              <View style={styles.headerAiIconOuter}>
                <LinearGradient
                  colors={['#587FB2', '#426A9A']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.headerAiIcon}
                >
                  <Ionicons name="sparkles" size={18} color="#F4F8FF" />
                </LinearGradient>
              </View>

              <View style={styles.headerBadge}>
                <View style={styles.headerBadgeDot} />
                <Text style={styles.headerBadgeText}>AI TUTOR</Text>
              </View>
            </View>

            <Text style={styles.headerTitle}>AI Teacher</Text>
            <Text style={styles.headerSubtitle}>Choose a learning mode or continue practicing</Text>

            <View style={styles.headerBottomRow}>
              <View style={styles.headerDecorator} />

              <View style={styles.headerStatus}>
                <Ionicons name="flash-outline" size={10} color="#AFC9E6" />
                <Text style={styles.headerStatusText}>Personalized practice</Text>
              </View>
            </View>
          </LinearGradient>
        </View>

        {/* СПИСОК РАЗГОВОРОВ */}
        <FlatList<Conversation>
          data={conversations}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }: ListRenderItemInfo<Conversation>) => (
            <ConversationItem
              item={item}
              onPress={(conversationId) => navigation.navigate('Conversation', { conversationId })}
              onDelete={() => handleDelete(item.id)}
            />
          )}
          /* ЭТАП 8. EMPTY STATE */
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIconOuter}>
                <LinearGradient
                  colors={['#587FB2', '#355F8F']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.emptyIcon}
                >
                  <Ionicons name="sparkles" size={30} color="#F4F8FF" />
                </LinearGradient>
              </View>

              <Text style={styles.emptyText}>Start Your Journey</Text>
              <Text style={styles.emptySubText}>
                Choose an AI learning mode and start your first lesson!
              </Text>
            </View>
          }
          contentContainerStyle={{ paddingHorizontal: 15, paddingBottom: insets.bottom + 110 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#AFC9E6"
            />
          }
          onEndReached={handleLoadMore}
          onEndReachedThreshold={0.3}
          ListFooterComponent={() =>
            isMoreLoading ? <ActivityIndicator style={{ marginVertical: 20 }} color="#AFC9E6" /> : null
          }
        />

        {/* FAB КНОПКА ОТКРЫТИЯ ВЫБОРА РЕЖИМА */}
        <TouchableOpacity
          onPress={() => setIsModeModalVisible(true)}
          style={[styles.fabContainer, { bottom: insets.bottom + 60 }]}
          activeOpacity={0.8}
        >
          <LinearGradient colors={['#426A9A', '#355F8F']} style={styles.fab}>
            <Ionicons name="add" size={34} color="#F4F8FF" />
          </LinearGradient>
        </TouchableOpacity>

        {/* ЭТАП 5 & 7. МОДАЛЬНОЕ ОКНО ВЫБОРА РЕЖИМА (BOTTOM SHEET MODAL) */}
        <Modal
          visible={isModeModalVisible}
          animationType="slide"
          transparent={true}
          onRequestClose={() => setIsModeModalVisible(false)}
        >
          <View style={styles.modalOverlay}>
            <TouchableOpacity
              style={styles.modalBackdrop}
              activeOpacity={1}
              onPress={() => setIsModeModalVisible(false)}
            />

            <View style={[styles.modalContent, { paddingBottom: insets.bottom + 20 }]}>
              <View style={styles.modalHeader}>
                <View style={styles.modalHandle} />

                <View style={styles.modalAiIconOuter}>
                  <LinearGradient
                    colors={['#587FB2', '#355F8F']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.modalAiIcon}
                  >
                    <Ionicons name="sparkles" size={18} color="#F4F8FF" />
                  </LinearGradient>
                </View>

                <Text style={styles.modalTitle}>Choose AI Mode</Text>
                <Text style={styles.modalSubtitle}>Select how you want to learn today</Text>
              </View>

              {isCreating ? (
                <View style={styles.modalLoadingContainer}>
                  <ActivityIndicator size="large" color="#AFC9E6" />
                  <Text style={styles.modalLoadingText}>Preparing your lesson...</Text>
                </View>
              ) : (
                <ScrollView
                  style={styles.modalScrollView}
                  showsVerticalScrollIndicator={false}
                >
                  {(Object.keys(MODE_INFO) as ConversationMode[]).map((modeKey) => {
                    const info = MODE_INFO[modeKey];
                    return (
                      <TouchableOpacity
                        key={modeKey}
                        style={styles.modeCard}
                        onPress={() => handleSelectModeAndCreate(modeKey)}
                        activeOpacity={0.7}
                      >
                        <LinearGradient
                          colors={info.colors}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.modeIconContainer}
                        >
                          <Ionicons name={info.icon} size={24} color="#F4F8FF" />
                        </LinearGradient>

                        <View style={styles.modeTextContainer}>
                          <Text style={styles.modeCardTitle}>{info.title}</Text>
                          <Text style={styles.modeCardDescription}>{info.description}</Text>
                        </View>

                        <View style={styles.modeArrow}>
                          <Ionicons name="chevron-forward" size={18} color="#AFC9E6" />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              )}
            </View>
          </View>
        </Modal>

        {appAlert}
      </LinearGradient>
    </GestureHandlerRootView>
  );
}

// --- СТИЛИ ---
const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  centered: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    paddingBottom: 8,
    paddingHorizontal: 16,
  },
  headerCard: {
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.2)',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 5,
  },
  headerAiIconOuter: {
    width: 34,
    height: 34,
    borderRadius: 11,
    padding: 2,
    backgroundColor: 'rgba(175,201,230,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.13)',
  },
  headerAiIcon: {
    flex: 1,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(127,207,154,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(127,207,154,0.13)',
  },
  headerBadgeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#7FCF9A',
    marginRight: 5,
  },
  headerBadgeText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#A4D9B4',
    letterSpacing: 0.7,
  },
  headerTitle: {
    fontSize: 23,
    fontWeight: '800',
    color: '#F4F8FF',
    textAlign: 'left',
    letterSpacing: 0.1,
  },
  headerSubtitle: {
    fontSize: 11,
    color: 'rgba(220,235,250,0.58)',
    textAlign: 'left',
    marginTop: 2,
  },
  headerBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 7,
  },
  headerDecorator: {
    height: 1,
    backgroundColor: 'rgba(175,201,230,0.25)',
    borderRadius: 1,
    width: '24%',
  },
  headerStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 7,
    backgroundColor: 'rgba(66,106,154,0.13)',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.1)',
  },
  headerStatusText: {
    fontSize: 8,
    fontWeight: '700',
    color: '#AFC9E6',
    marginLeft: 4,
    letterSpacing: 0.1,
  },
  itemOuterContainer: {
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 3,
  },
  itemContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1D2F',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.14)',
    padding: 14,
    overflow: 'hidden',
  },
  itemIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.12)',
  },
  itemContent: {
    flex: 1,
    paddingRight: 8,
  },
  itemModeTag: {
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 3,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F2F7FD',
  },
  itemSubtitle: {
    fontSize: 13,
    color: 'rgba(220,235,250,0.56)',
    marginTop: 4,
  },
  itemArrow: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.035)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.08)',
  },
  emptyContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: '25%',
    opacity: 0.9,
    paddingHorizontal: 20,
  },
  emptyIconOuter: {
    width: 84,
    height: 84,
    borderRadius: 25,
    padding: 3,
    backgroundColor: 'rgba(121,165,218,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.13)',
    shadowColor: '#426A9A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 6,
  },
  emptyIcon: {
    flex: 1,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyText: {
    fontSize: 22,
    fontWeight: '700',
    color: '#EAF2FF',
    marginTop: 20,
  },
  emptySubText: {
    fontSize: 15,
    color: 'rgba(220,235,250,0.58)',
    marginTop: 8,
    textAlign: 'center',
    paddingHorizontal: 40,
    lineHeight: 22,
  },
  fabContainer: {
    position: 'absolute',
    right: 20,
  },
  fab: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.18)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
  },
  deleteButton: {
    backgroundColor: '#7F3944',
    justifyContent: 'center',
    alignItems: 'center',
    width: 75,
    borderRadius: 16,
    marginLeft: 10,
  },
  /* СТИЛИ МОДАЛЬНОГО ОКНА (BOTTOM SHEET) */
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2,8,18,0.72)',
    justifyContent: 'flex-end',
  },
  modalBackdrop: {
    flex: 1,
  },
  modalContent: {
    backgroundColor: '#0D1B2A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
    maxHeight: '84%',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.18)',
  },
  modalHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  modalHandle: {
    width: 42,
    height: 4,
    backgroundColor: 'rgba(175,201,230,0.2)',
    borderRadius: 2,
    marginBottom: 16,
  },
  modalAiIconOuter: {
    width: 48,
    height: 48,
    borderRadius: 15,
    padding: 2,
    backgroundColor: 'rgba(121,165,218,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.15)',
    marginBottom: 11,
  },
  modalAiIcon: {
    flex: 1,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: '#F4F8FF',
  },
  modalSubtitle: {
    fontSize: 14,
    color: 'rgba(220,235,250,0.55)',
    marginTop: 4,
  },
  modalScrollView: {
    marginBottom: 10,
  },
  modalLoadingContainer: {
    paddingVertical: 50,
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalLoadingText: {
    color: '#DCEBFA',
    marginTop: 15,
    fontSize: 15,
  },
  modeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16263B',
    borderRadius: 17,
    padding: 13,
    marginBottom: 11,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.13)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 2,
  },
  modeIconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.12)',
  },
  modeTextContainer: {
    flex: 1,
    paddingRight: 10,
  },
  modeCardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#F2F7FD',
  },
  modeCardDescription: {
    fontSize: 12,
    color: 'rgba(220,235,250,0.54)',
    marginTop: 4,
    lineHeight: 16,
  },
  modeArrow: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(66,106,154,0.16)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.1)',
  },
});