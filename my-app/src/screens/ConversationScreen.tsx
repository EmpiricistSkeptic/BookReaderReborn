import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
  memo,
} from 'react';

import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  LayoutAnimation,
  Animated,
  ListRenderItemInfo,
} from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useHeaderHeight } from '@react-navigation/elements';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  getConversationDetails,
  getConversationMessages,
  sendMessage,
  PaginatedMessagesResponse,
} from '../services/conversationService';

import { useAppAlert } from '../components/AppAlert';

import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { RootStackParamList } from '../navigation/types';

// --- ТИПЫ И ИНТЕРФЕЙСЫ ---

export interface Message {
  id: number | string;
  role: 'user' | 'assistant' | 'system' | string;
  content: string;
  timestamp?: string;
  created_at?: string;
  [key: string]: any;
}

export interface SendMessageResponse {
  user_message: Message;
  ai_response?: Message;
  [key: string]: any;
}

type ConversationScreenProps = NativeStackScreenProps<RootStackParamList, 'Conversation'>;

interface PromptItem {
  icon: keyof typeof Ionicons.glyphMap;
  text: string;
}

interface ChatEmptyStateProps {
  onPromptPress: (promptText: string) => void;
}

interface ChatHeaderBannerProps {
  onBackPress?: () => void;
}

interface MessageBubbleProps {
  message: Message;
}

// --- КОМПОНЕНТЫ АВАТАРОВ ---

const AiAvatar: React.FC = memo(() => (
  <View style={styles.avatarWrapper}>
    <LinearGradient
      colors={['#587FB2', '#426A9A']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.aiAvatarGradient}
    >
      <Ionicons
        name="sparkles"
        size={13}
        color="#F4F8FF"
        style={styles.iconCentered}
      />
    </LinearGradient>
  </View>
));

const UserAvatar: React.FC = memo(() => (
  <View style={styles.avatarWrapper}>
    <LinearGradient
      colors={['#4E78AA', '#355F8F']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.userAvatarGradient}
    >
      <Ionicons
        name="person"
        size={13}
        color="#F4F8FF"
        style={styles.iconCentered}
      />
    </LinearGradient>
  </View>
));

// --- ВЕРХНИЙ БАННЕР ---

const ChatHeaderBanner: React.FC<ChatHeaderBannerProps> = memo(
  ({ onBackPress }) => (
    <View style={styles.headerBannerContainer}>
      <LinearGradient
        colors={[
          'rgba(38, 66, 102, 0.62)',
          'rgba(15, 29, 47, 0.96)',
          'rgba(11, 25, 42, 0.98)',
        ]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.headerBannerGradient}
      >
        <View style={styles.headerBannerGlow} />

        <View style={styles.headerBannerContent}>
          {onBackPress && (
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.headerBackButton}
              onPress={onBackPress}
            >
              <Ionicons
                name="chevron-back"
                size={20}
                color="#DCEBFA"
                style={{ paddingRight: 2 }}
              />
            </TouchableOpacity>
          )}

          <View style={styles.headerBannerAvatarWrapper}>
            <View style={styles.headerBannerAvatarOuter}>
              <LinearGradient
                colors={['#6489B9', '#426A9A', '#344F7A']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.headerBannerAvatar}
              >
                <Ionicons
                  name="sparkles"
                  size={18}
                  color="#F4F8FF"
                  style={styles.iconCentered}
                />
              </LinearGradient>
            </View>

            <View style={styles.onlineStatusDot} />
          </View>

          <View style={styles.headerBannerTextGroup}>
            <View style={styles.headerBannerTitleRow}>
              <Text style={styles.headerBannerTitle}>
                AI Language Tutor
              </Text>

              <View style={styles.aiBadgeTag}>
                <Ionicons
                  name="sparkles"
                  size={9}
                  color="#C9DDF3"
                  style={styles.aiBadgeIcon}
                />
                <Text style={styles.aiBadgeTagText}>
                  PRO AI
                </Text>
              </View>
            </View>

            <Text style={styles.headerBannerSubtitle}>
              Online • Always ready to help you practice
            </Text>
          </View>

          <View style={styles.headerLivePill}>
            <View style={styles.headerLiveDot} />
            <Text style={styles.headerLiveText}>
              LIVE
            </Text>
          </View>
        </View>
      </LinearGradient>
    </View>
  )
);

// --- ПРИВЕТСТВЕННЫЙ ЭКРАН ---

const ChatEmptyState: React.FC<ChatEmptyStateProps> = memo(
  ({ onPromptPress }) => {
    const prompts: PromptItem[] = [
      {
        icon: 'checkmark-done-circle-outline',
        text: 'Correct my sentence: "I goed to the cinema yesterday."',
      },
      {
        icon: 'help-circle-outline',
        text: 'What is the difference between "affect" and "effect"?',
      },
      {
        icon: 'book-outline',
        text: 'Give me an example of the Past Perfect tense.',
      },
    ];

    return (
      <View style={styles.emptyStateContainer}>
        <View style={styles.emptyStateContent}>
          <View style={styles.aiBadgeWrapper}>
            <LinearGradient
              colors={[
                'rgba(72, 112, 161, 0.22)',
                'rgba(53, 95, 143, 0.03)',
              ]}
              style={styles.aiBadgeGlow}
            />

            <View style={styles.emptyStateAvatarOuter}>
              <LinearGradient
                colors={['#6489B9', '#426A9A', '#344F7A']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.emptyStateAvatar}
              >
                <Ionicons
                  name="sparkles"
                  size={34}
                  color="#F4F8FF"
                  style={styles.iconCentered}
                />
              </LinearGradient>
            </View>
          </View>

          <Text style={styles.emptyStateTitle}>
            AI Language Tutor
          </Text>

          <Text style={styles.emptyStateSubtitle}>
            Ask questions, correct grammar, or practice real-world
            language skills together.
          </Text>

          <View style={styles.promptsContainer}>
            <Text style={styles.promptsTitle}>
              SUGGESTED PROMPTS
            </Text>

            {prompts.map((prompt, index) => (
              <TouchableOpacity
                key={index}
                activeOpacity={0.75}
                style={styles.promptButton}
                onPress={() => onPromptPress(prompt.text)}
              >
                <View style={styles.promptIconBadge}>
                  <Ionicons
                    name={prompt.icon}
                    size={18}
                    color="#AFC9E6"
                    style={styles.iconCentered}
                  />
                </View>

                <Text style={styles.promptText}>
                  {prompt.text}
                </Text>

                <Ionicons
                  name="chevron-forward"
                  size={16}
                  color="rgba(220, 235, 250, 0.28)"
                />
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    );
  }
);

// --- ИНДИКАТОР НАБОРА ---

const TypingIndicator: React.FC = memo(() => {
  const animations = useRef<Animated.Value[]>([
    new Animated.Value(0),
    new Animated.Value(0),
    new Animated.Value(0),
  ]).current;

  useEffect(() => {
    const createAnimation = (
      anim: Animated.Value,
      delay: number
    ) => {
      return Animated.sequence([
        Animated.delay(delay),

        Animated.loop(
          Animated.sequence([
            Animated.timing(anim, {
              toValue: 1,
              duration: 380,
              useNativeDriver: true,
            }),

            Animated.timing(anim, {
              toValue: 0,
              duration: 380,
              useNativeDriver: true,
            }),
          ])
        ),
      ]);
    };

    const animGroup = Animated.parallel([
      createAnimation(animations[0], 0),
      createAnimation(animations[1], 150),
      createAnimation(animations[2], 300),
    ]);

    animGroup.start();

    return () => {
      animGroup.stop();
    };
  }, [animations]);

  return (
    <View style={[styles.aiMessageRow, { marginVertical: 6 }]}>
      <AiAvatar />

      <View
        style={[
          styles.messageBubble,
          styles.aiMessageBubble,
          styles.typingBubbleContainer,
        ]}
      >
        {animations.map((anim, index) => (
          <Animated.View
            key={index}
            style={[
              styles.typingDot,
              {
                opacity: anim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.35, 1],
                }),

                transform: [
                  {
                    translateY: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -4],
                    }),
                  },
                  {
                    scale: anim.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.85, 1.25],
                    }),
                  },
                ],
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
});

// --- ПУЗЫРЬ СООБЩЕНИЯ ---

const MessageBubble: React.FC<MessageBubbleProps> = memo(
  ({ message }) => {
    const isUser = message.role === 'user';

    return (
      <View
        style={[
          styles.messageRow,
          isUser
            ? styles.userMessageRow
            : styles.aiMessageRow,
        ]}
      >
        {!isUser && <AiAvatar />}

        {isUser ? (
          <LinearGradient
            colors={['#4D79AB', '#355F8F']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.messageBubble,
              styles.userMessageBubble,
            ]}
          >
            <Text style={styles.userMessageText} selectable>
              {message.content}
            </Text>
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.messageBubble,
              styles.aiMessageBubble,
            ]}
          >
            <Text style={styles.aiMessageText} selectable>
              {message.content}
            </Text>
          </View>
        )}

        {isUser && <UserAvatar />}
      </View>
    );
  }
);

// --- ГЛАВНЫЙ ЭКРАН ---

export default function ConversationScreen({
  route,
  navigation,
}: ConversationScreenProps) {
  const { conversationId } = route.params;

  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const { showAppAlert, appAlert } = useAppAlert();

  /*
   * ВАЖНО:
   * messages всегда хранится в порядке:
   *
   * новые → старые
   *
   * messages[0] — самое новое сообщение.
   */

  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] =
    useState<boolean>(false);
  const [nextCursor, setNextCursor] =
    useState<string | null>(null);
  const [sending, setSending] = useState<boolean>(false);
  const [input, setInput] = useState<string>('');

  const flatListRef = useRef<FlatList<Message>>(null);
  const loadingMoreRef = useRef<boolean>(false);

  const handleBackPress = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  // --- ПЕРВОНАЧАЛЬНАЯ ЗАГРУЗКА ---

  const loadInitialData = useCallback(async () => {
    try {
      setLoading(true);

      console.log('🚀 [CHAT] Старт загрузки чата...');

      getConversationDetails(conversationId)
        .then((data) => {
          if (data?.title) {
            navigation.setOptions({
              title: data.title,
            });
          }
        })
        .catch(() => {});

      const messagesData = await getConversationMessages(conversationId);
      if (!messagesData) {
        throw new Error("Empty response from getConversationMessages");
      }

      if (
        messagesData &&
        Array.isArray(messagesData.results)
      ) {
        console.log(
          '=================================================='
        );

        console.log(
          '📥 [СЫРЫЕ ДАННЫЕ С СЕРВЕРА] Первая страница:'
        );

        messagesData.results.forEach((message, index) => {
          const time =
            message.timestamp ??
            message.created_at ??
            'НЕТ ВРЕМЕНИ';

          console.log(
            `[Сервер #${index}] ID: ${message.id} | ` +
              `Time: ${time} | Role: ${message.role} | ` +
              `"${message.content
                ?.substring(0, 15)
                .replace(/\n/g, ' ')}..."`
          );
        });

        console.log(
          '=================================================='
        );

        /*
         * Бэкенд уже должен возвращать:
         * новые → старые
         *
         * Поэтому reverse здесь не нужен.
         */

        setMessages(messagesData.results);
        setNextCursor(messagesData.next);
      }
    } catch (error) {
      console.error(
        '❌ [CHAT] Ошибка первичной загрузки:',
        error
      );

      showAppAlert({
        title: 'Error',
        message: 'Failed to load conversation.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [conversationId, navigation, showAppAlert]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // --- ПОДГРУЗКА БОЛЕЕ СТАРЫХ СООБЩЕНИЙ ---

  const handleLoadMore = useCallback(async () => {
    if (loadingMoreRef.current) {
      console.log(
        '⏳ [PAGINATION] Пропуск: загрузка уже идет...'
      );
      return;
    }

    if (!nextCursor) {
      console.log(
        '🏁 [PAGINATION] Пропуск: больше нет старых сообщений'
      );
      return;
    }

    loadingMoreRef.current = true;
    setLoadingMore(true);

    try {
      console.log(
        '📜 [PAGINATION] Загружаем более старые сообщения...'
      );

      const data = await getConversationMessages(conversationId, nextCursor);
      if (!data) {
        throw new Error("Empty response from getConversationMessages");
      }

      if (!data || !Array.isArray(data.results)) {
        return;
      }

      console.log('📦 [RAW PAGE FROM SERVER]');

      data.results.forEach((message, index) => {
        console.log(
          `#${index} | ID: ${message.id} | ` +
            `${message.content.substring(0, 20)}`
        );
      });

      setMessages((previousMessages) => {
        const existingIds = new Set(
          previousMessages.map((message) =>
            String(message.id)
          )
        );

        const uniqueOlderMessages =
          data.results.filter(
            (message) =>
              !existingIds.has(String(message.id))
          );

        const total =
          previousMessages.length +
          uniqueOlderMessages.length;

        console.log(
          `🎉 [PAGINATION] Добавлено старых сообщений: ` +
            `${uniqueOlderMessages.length}. ` +
            `Всего сообщений: ${total}`
        );

        /*
         * previousMessages:
         * новые → старые
         *
         * data.results:
         * ещё более старые
         *
         * Поэтому старую страницу добавляем в конец.
         */

        return [
          ...previousMessages,
          ...uniqueOlderMessages,
        ];
      });

      setNextCursor(data.next);
    } catch (error) {
      console.error(
        '❌ [PAGINATION] Ошибка подгрузки:',
        error
      );
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [conversationId, nextCursor]);

  // --- ДИАГНОСТИЧЕСКИЙ ЛОГ ---

  useEffect(() => {
    if (messages.length === 0) {
      return;
    }

    console.log(
      '=================================================='
    );

    console.log(
      '📱 [ОТОБРАЖЕНИЕ] Порядок от низа к верху:'
    );

    /*
     * В inverted FlatList:
     * messages[0] находится внизу экрана.
     */

    messages.forEach((message, index) => {
      const time =
        message.timestamp ??
        message.created_at ??
        'НЕТ ВРЕМЕНИ';

      let tag = `[Индекс ${index}]`;

      if (index === 0) {
        tag = '⬇️ [САМЫЙ НИЗ ЭКРАНА]';
      }

      if (index === messages.length - 1) {
        tag = '⬆️ [САМЫЙ ВЕРХ ЭКРАНА]';
      }

      console.log(
        `${tag} -> ID: ${message.id} | ` +
          `Time: ${time} | Role: ${message.role} | ` +
          `"${message.content
            ?.substring(0, 15)
            .replace(/\n/g, ' ')}..."`
      );
    });

    console.log(
      '=================================================='
    );
  }, [messages]);

  // --- ОТПРАВКА СООБЩЕНИЯ ---

  const handleSend = async () => {
    if (input.trim().length === 0 || sending) {
      return;
    }

    const userMessageContent = input.trim();

    setInput('');

    console.log(
      '📤 [SEND] Отправка сообщения:',
      userMessageContent
    );

    LayoutAnimation.configureNext(
      LayoutAnimation.Presets.easeInEaseOut
    );

    setSending(true);

    const isFirstMessage = messages.length === 0;
    const tempId = `optimistic-${Date.now()}`;

    const optimisticUserMessage: Message = {
      id: tempId,
      role: 'user',
      content: userMessageContent,
    };

    /*
     * Пока ИИ ещё не ответил, сообщение пользователя —
     * самое новое, поэтому ставим его в начало.
     */

    setMessages((previousMessages) => [
      optimisticUserMessage,
      ...previousMessages,
    ]);

    requestAnimationFrame(() => {
      flatListRef.current?.scrollToOffset({
        offset: 0,
        animated: true,
      });
    });

    try {
      const response: SendMessageResponse =
        await sendMessage(
          conversationId,
          userMessageContent
        );

      console.log(
        '🤖 [SEND] Ответ сервера получен:',
        response
      );

      setMessages((previousMessages) => {
        /*
         * Удаляем оптимистическое сообщение.
         */

        const withoutOptimistic =
          previousMessages.filter(
            (message) => message.id !== tempId
          );

        const existingIds = new Set(
          withoutOptimistic.map((message) =>
            String(message.id)
          )
        );

        const incomingMessages: Message[] = [];

        /*
         * Ответ ИИ создан позже сообщения пользователя,
         * поэтому он является самым новым.
         *
         * Итоговый порядок:
         * ai_response → user_message → старая история
         */

        if (response?.ai_response) {
          incomingMessages.push(
            response.ai_response
          );
        }

        if (response?.user_message) {
          incomingMessages.push(
            response.user_message
          );
        }

        const uniqueIncoming =
          incomingMessages.filter(
            (message) =>
              !existingIds.has(String(message.id))
          );

        return [
          ...uniqueIncoming,
          ...withoutOptimistic,
        ];
      });

      console.log(
        '✅ [SEND] Сообщения добавлены в стейт'
      );

      if (
        isFirstMessage &&
        response?.user_message?.content
      ) {
        const newTitle =
          response.user_message.content.substring(0, 20) +
          '...';

        navigation.setOptions({
          title: newTitle,
        });
      }

      requestAnimationFrame(() => {
        flatListRef.current?.scrollToOffset({
          offset: 0,
          animated: true,
        });
      });
    } catch (error) {
      console.error(
        '❌ [SEND] Ошибка отправки:',
        error
      );

      showAppAlert({
        title: 'Error',
        message: 'Failed to send message.',
        type: 'error',
      });

      setInput(userMessageContent);

      setMessages((previousMessages) =>
        previousMessages.filter(
          (message) => message.id !== tempId
        )
      );
    } finally {
      setSending(false);
    }
  };

  const handlePromptPress = useCallback(
    (promptText: string) => {
      setInput(promptText);
    },
    []
  );

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<Message>) => (
      <MessageBubble message={item} />
    ),
    []
  );

  const renderListFooter = useCallback(() => {
    if (!loadingMore) {
      return null;
    }

    return (
      <View style={styles.loadingMoreContainer}>
        <ActivityIndicator
          size="small"
          color="#AFC9E6"
        />
      </View>
    );
  }, [loadingMore]);

  if (loading) {
    return (
      <LinearGradient
        colors={['#071426', '#0D1B2A', '#10243A']}
        style={styles.centered}
      >
        <ActivityIndicator
          size="large"
          color="#AFC9E6"
        />
        {appAlert}
      </LinearGradient>
    );
  }

  const topSafeArea =
    insets.top > 0
      ? insets.top
      : Platform.OS === 'ios'
        ? 12
        : 8;

  const keyboardOffset =
    Platform.OS === 'ios'
      ? headerHeight > 0
        ? headerHeight
        : topSafeArea
      : 0;

  return (
    <LinearGradient
      colors={[
        '#071426',
        '#0D1B2A',
        '#10243A',
      ]}
      style={[
        styles.container,
        {
          paddingTop: topSafeArea,
        },
      ]}
    >
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={
          Platform.OS === 'ios'
            ? 'padding'
            : 'height'
        }
        keyboardVerticalOffset={keyboardOffset}
      >
        <ChatHeaderBanner
          onBackPress={handleBackPress}
        />

        {messages.length === 0 && !sending ? (
          <ChatEmptyState
            onPromptPress={handlePromptPress}
          />
        ) : (
          <FlatList<Message>
            ref={flatListRef}
            data={messages}
            keyExtractor={(item) =>
              String(item.id)
            }
            renderItem={renderItem}
            inverted
            ListHeaderComponent={
              sending
                ? <TypingIndicator />
                : null
            }
            ListFooterComponent={
              renderListFooter
            }
            onEndReached={handleLoadMore}
            onEndReachedThreshold={0.2}
            maintainVisibleContentPosition={{
              minIndexForVisible: 0,
            }}
            contentContainerStyle={{
              paddingHorizontal: 16,
              paddingBottom: 20,
              paddingTop: 4,
            }}
          />
        )}

        <View
          style={[
            styles.inputContainer,
            {
              paddingBottom:
                insets.bottom > 0
                  ? insets.bottom
                  : 12,
            },
          ]}
        >
          <View style={styles.inputWrapper}>
            <TextInput
              style={styles.input}
              value={input}
              onChangeText={setInput}
              placeholder="Ask your AI teacher..."
              placeholderTextColor="rgba(220, 235, 250, 0.38)"
              multiline
            />

            <TouchableOpacity
              activeOpacity={0.8}
              style={[
                styles.sendButton,
                input.trim().length === 0 &&
                  styles.sendButtonDisabled,
              ]}
              onPress={handleSend}
              disabled={
                input.trim().length === 0 ||
                sending
              }
            >
              <LinearGradient
                colors={
                  input.trim().length > 0
                    ? [
                        '#527BAE',
                        '#355F8F',
                      ]
                    : [
                        'rgba(255,255,255,0.08)',
                        'rgba(255,255,255,0.04)',
                      ]
                }
                style={
                  styles.sendButtonGradient
                }
              >
                <Ionicons
                  name="arrow-up"
                  size={18}
                  color={
                    input.trim().length > 0
                      ? '#F4F8FF'
                      : 'rgba(220,235,250,0.28)'
                  }
                  style={styles.iconCentered}
                />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>

      {appAlert}
    </LinearGradient>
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
  iconCentered: {
    textAlign: 'center',
  },
  loadingMoreContainer: {
    paddingVertical: 12,
    alignItems: 'center',
  },

  // --- HEADER BANNER ---
  headerBannerContainer: {
    marginBottom: 10,
    marginTop: 4,
    marginHorizontal: 16,
  },
  headerBannerGradient: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(121, 165, 218, 0.24)',
    paddingVertical: 11,
    paddingHorizontal: 12,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 4,
  },
  headerBannerGlow: {
    position: 'absolute',
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(74, 116, 170, 0.08)',
    top: -65,
    left: -35,
  },
  headerBannerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerBackButton: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.045)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: 'rgba(175, 201, 230, 0.12)',
  },
  headerBannerAvatarWrapper: {
    position: 'relative',
    marginRight: 11,
  },
  headerBannerAvatarOuter: {
    width: 44,
    height: 44,
    borderRadius: 15,
    padding: 2,
    backgroundColor: 'rgba(132, 171, 217, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(175, 201, 230, 0.16)',
  },
  headerBannerAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
  onlineStatusDot: {
    position: 'absolute',
    bottom: -1,
    right: -1,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#7FCF9A',
    borderWidth: 2,
    borderColor: '#10243A',
  },
  headerBannerTextGroup: {
    flex: 1,
  },
  headerBannerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#F4F8FF',
  },
  aiBadgeTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(86, 121, 164, 0.19)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(175, 201, 230, 0.18)',
  },
  aiBadgeIcon: {
    marginRight: 3,
  },
  aiBadgeTagText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#C9DDF3',
    letterSpacing: 0.5,
  },
  headerBannerSubtitle: {
    fontSize: 11,
    color: 'rgba(220, 235, 250, 0.58)',
    marginTop: 2,
  },
  headerLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: 'rgba(127, 207, 154, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(127, 207, 154, 0.16)',
  },
  headerLiveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#7FCF9A',
    marginRight: 5,
  },
  headerLiveText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#A4D9B4',
    letterSpacing: 0.8,
  },

  // --- EMPTY STATE STYLES ---
  emptyStateContainer: {
    flex: 1,
    paddingHorizontal: 20,
  },
  emptyStateContent: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: 20,
  },
  aiBadgeWrapper: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  aiBadgeGlow: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
  },
  emptyStateAvatarOuter: {
    width: 82,
    height: 82,
    borderRadius: 25,
    padding: 3,
    backgroundColor: 'rgba(121, 165, 218, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(175, 201, 230, 0.16)',
    shadowColor: '#426A9A',
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.24,
    shadowRadius: 14,
    elevation: 8,
  },
  emptyStateAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyStateTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: '#F4F8FF',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  emptyStateSubtitle: {
    fontSize: 14,
    color: 'rgba(220, 235, 250, 0.66)',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
    maxWidth: '90%',
  },
  promptsContainer: {
    marginTop: 28,
    width: '100%',
  },
  promptsTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: 'rgba(220, 235, 250, 0.4)',
    marginBottom: 10,
    letterSpacing: 1.2,
    textAlign: 'left',
    paddingLeft: 4,
  },
  promptButton: {
    backgroundColor: '#0F1D2F',
    borderRadius: 15,
    borderWidth: 1,
    borderColor: 'rgba(121, 165, 218, 0.13)',
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.13,
    shadowRadius: 6,
    elevation: 2,
  },
  promptIconBadge: {
    width: 31,
    height: 31,
    borderRadius: 10,
    backgroundColor: 'rgba(66, 106, 154, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
    borderWidth: 1,
    borderColor: 'rgba(121, 165, 218, 0.12)',
  },
  promptText: {
    color: '#E8F1FA',
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
    lineHeight: 18,
  },

  // --- MESSAGES & AVATARS ---
  messageRow: {
    flexDirection: 'row',
    marginVertical: 6,
    alignItems: 'flex-end',
  },
  userMessageRow: {
    justifyContent: 'flex-end',
  },
  aiMessageRow: {
    justifyContent: 'flex-start',
  },
  avatarWrapper: {
    marginBottom: 2,
  },
  aiAvatarGradient: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 8,
    borderWidth: 1,
    borderColor: 'rgba(175, 201, 230, 0.18)',
  },
  userAvatarGradient: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 8,
    borderWidth: 1,
    borderColor: 'rgba(175, 201, 230, 0.16)',
  },

  // --- BUBBLES ---
  messageBubble: {
    maxWidth: '78%',
    paddingHorizontal: 15,
    paddingVertical: 10,
  },
  userMessageBubble: {
    borderRadius: 18,
    borderBottomRightRadius: 4,
    shadowColor: '#355F8F',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.22,
    shadowRadius: 6,
    elevation: 3,
  },
  aiMessageBubble: {
    backgroundColor: '#16263B',
    borderRadius: 18,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(121, 165, 218, 0.12)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 1,
  },
  userMessageText: {
    fontSize: 14.5,
    color: '#F4F8FF',
    fontWeight: '500',
    lineHeight: 21,
  },
  aiMessageText: {
    fontSize: 14.5,
    color: '#E8F1FA',
    lineHeight: 21,
  },

  // --- TYPING INDICATOR ---
  typingBubbleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#88B2DD',
    marginHorizontal: 3,
  },

  // --- INPUT AREA ---
  inputContainer: {
    paddingHorizontal: 14,
    paddingTop: 8,
    backgroundColor: 'rgba(7, 20, 38, 0.92)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(121, 165, 218, 0.1)',
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F1D2F',
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(121, 165, 218, 0.2)',
    paddingHorizontal: 14,
    paddingVertical: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 7,
    elevation: 2,
  },
  input: {
    flex: 1,
    minHeight: 38,
    maxHeight: 120,
    color: '#F4F8FF',
    fontSize: 14.5,
    paddingTop: Platform.OS === 'ios' ? 8 : 6,
    paddingBottom: 8,
    marginRight: 6,
  },
  sendButton: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendButtonDisabled: {
    opacity: 0.5,
  },
  sendButtonGradient: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(220, 235, 250, 0.12)',
  },
});