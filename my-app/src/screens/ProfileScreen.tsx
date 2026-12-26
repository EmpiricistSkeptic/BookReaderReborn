import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Image,
  Modal,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';

import { AuthContext } from '../contexts/AuthContext';
import {
  apiRequest,
  connectFlashLingo,
  disconnectFlashLingo,
  getFlashLingoStatus,
  FlashLingoStatusResponse,
} from '../services/apiService';
import { getFlashLingoErrorMessage } from '../utils/flashlingoErrors';
import { linkGoogleAccount } from '../services/authService';
import { useAppAlert } from '../components/AppAlert';
import ReadingActivitySection from '../components/ReadingActivitySection';

const { width } = Dimensions.get('window');

// --- ТИПЫ И ИНТЕРФЕЙСЫ ---
export interface SelectOption {
  value: string;
  label: string;
}

export interface UserProfile {
  id?: number | string;
  native_language?: string;
  language_to_learn?: string;
  current_level?: string;
  avatar_url?: string;
  created_at?: string;
  is_google_user?: boolean;
  [key: string]: any;
}

export interface ProfileUpdates {
  native_language?: string;
  language_to_learn?: string;
  current_level?: string;
  avatar?: ImagePicker.ImagePickerAsset;
}

export type ModalType = 'native' | 'learn' | '';

interface AuthUser {
  id: number | string;
  first_name?: string;
  username?: string;
  email?: string;
}

interface AuthContextType {
  user: AuthUser | null;
  signOut: () => void;
}

// --- КОНСТАНТЫ ---
const LANGUAGE_OPTIONS: SelectOption[] = [
  { value: 'ru', label: 'Russian' },
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'zh', label: 'Chinese' },
  { value: 'ja', label: 'Japanese' },
  { value: 'id', label: 'Indonesian' },
];

const LEVEL_OPTIONS: SelectOption[] = [
  { value: 'A1', label: 'A1 - Beginner' },
  { value: 'A2', label: 'A2 - Elementary' },
  { value: 'B1', label: 'B1 - Intermediate' },
  { value: 'B2', label: 'B2 - Upper Intermediate' },
  { value: 'C1', label: 'C1 - Advanced' },
  { value: 'C2', label: 'C2 - Proficient' },
];

export default function ProfileScreen() {
  const { user, signOut } = useContext(AuthContext) as AuthContextType;
  const { showAppAlert, appAlert } = useAppAlert();

  // Динамический URL для профиля пользователя
  const profileUrl = user?.id ? `/profile/${user.id}/` : '';

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [updating, setUpdating] = useState<boolean>(false);
  const [linkingGoogle, setLinkingGoogle] = useState<boolean>(false);
  const [showLanguageModal, setShowLanguageModal] = useState<boolean>(false);
  const [showLevelModal, setShowLevelModal] = useState<boolean>(false);
  const [modalType, setModalType] = useState<ModalType>('');
  const [flashLingoStatus, setFlashLingoStatus] =
    useState<FlashLingoStatusResponse | null>(null);
  const [flashLingoStatusLoading, setFlashLingoStatusLoading] =
    useState<boolean>(true);
  const [flashLingoStatusError, setFlashLingoStatusError] =
    useState<string | null>(null);
  const [flashLingoAction, setFlashLingoAction] = useState<
    'connect' | 'disconnect' | null
  >(null);
  const flashLingoStatusRequestRef = useRef<number>(0);
  const flashLingoActionRef = useRef<'connect' | 'disconnect' | null>(null);

  useEffect(() => {
    if (profileUrl) {
      loadProfile();
    } else {
      setLoading(false);
    }
  }, [profileUrl]);

  const loadFlashLingoStatus = useCallback(async (): Promise<boolean> => {
    const version = ++flashLingoStatusRequestRef.current;

    setFlashLingoStatusLoading(true);
    setFlashLingoStatusError(null);

    try {
      const statusData = await getFlashLingoStatus();

      if (version !== flashLingoStatusRequestRef.current) {
        return false;
      }

      if (!statusData || typeof statusData.connected !== 'boolean') {
        setFlashLingoStatus(null);
        setFlashLingoStatusError('Could not check FlashLingo connection.');
        return false;
      }

      setFlashLingoStatus({
        connected: statusData.connected === true,
        connected_at: statusData.connected_at ?? null,
      });
      return statusData.connected === true;
    } catch (error) {
      if (version !== flashLingoStatusRequestRef.current) {
        return false;
      }

      setFlashLingoStatus(null);
      setFlashLingoStatusError(
        getFlashLingoErrorMessage(
          error,
          'Could not check FlashLingo connection.'
        )
      );
      return false;
    } finally {
      if (version === flashLingoStatusRequestRef.current) {
        setFlashLingoStatusLoading(false);
      }
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadFlashLingoStatus();
      return () => {
        flashLingoStatusRequestRef.current += 1;
      };
    }, [loadFlashLingoStatus])
  );

  const handleConnectFlashLingo = async () => {
    if (flashLingoActionRef.current) return;

    flashLingoActionRef.current = 'connect';
    setFlashLingoAction('connect');

    try {
      const result = await connectFlashLingo();

      if (result?.connected !== true) {
        throw new Error('FLASHLINGO_CONNECT_NOT_CONFIRMED');
      }

      const connected = await loadFlashLingoStatus();

      if (!connected) {
        showAppAlert({
          title: 'Connection not verified',
          message: 'Reopen your profile to check the FlashLingo connection.',
          type: 'warning',
        });
        return;
      }

      showAppAlert({
        title: 'FlashLingo connected',
        message: 'BookLingo is now connected to your FlashLingo account.',
        type: 'success',
      });
    } catch (error) {
      showAppAlert({
        title: 'Could not connect FlashLingo',
        message:
          error instanceof Error &&
          error.message === 'FLASHLINGO_CONNECT_NOT_CONFIRMED'
            ? 'FlashLingo did not confirm the connection. Please try again.'
            : getFlashLingoErrorMessage(
                error,
                'Could not connect FlashLingo. Please try again.'
              ),
        type: 'error',
      });
    } finally {
      flashLingoActionRef.current = null;
      setFlashLingoAction(null);
    }
  };

  const performFlashLingoDisconnect = async () => {
    if (flashLingoActionRef.current) return;

    flashLingoActionRef.current = 'disconnect';
    setFlashLingoAction('disconnect');

    try {
      const result = await disconnectFlashLingo();

      if (result?.connected !== false) {
        throw new Error('FLASHLINGO_DISCONNECT_NOT_CONFIRMED');
      }

      await loadFlashLingoStatus();

      showAppAlert({
        title: 'FlashLingo disconnected',
        message: 'Your existing flashcards in FlashLingo were not deleted.',
        type: 'success',
      });
    } catch (error) {
      showAppAlert({
        title: 'Could not disconnect FlashLingo',
        message:
          error instanceof Error &&
          error.message === 'FLASHLINGO_DISCONNECT_NOT_CONFIRMED'
            ? 'FlashLingo did not confirm the disconnection. Please try again.'
            : getFlashLingoErrorMessage(
                error,
                'Could not disconnect FlashLingo. Please try again.'
              ),
        type: 'error',
      });
    } finally {
      flashLingoActionRef.current = null;
      setFlashLingoAction(null);
    }
  };

  const handleDisconnectFlashLingo = () => {
    if (flashLingoActionRef.current) return;

    showAppAlert({
      title: 'Disconnect FlashLingo',
      message:
        'Your existing flashcards in FlashLingo will not be deleted.',
      type: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: () => {
            void performFlashLingoDisconnect();
          },
        },
      ],
    });
  };

  const loadProfile = async () => {
    if (!profileUrl) return;
    try {
      const profileData = await apiRequest<UserProfile>(profileUrl, 'GET');
      if (!profileData) {
        throw new Error("Empty response from profile endpoint");
      }
      setProfile(profileData);
    } catch (error) {
      console.error('Error loading profile:', error);
      showAppAlert({
        title: 'Error',
        message: 'Failed to load profile',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const updateProfile = async (updates: ProfileUpdates) => {
    if (!profileUrl) return;
    setUpdating(true);
    try {
      const formData = new FormData();

      if (updates.native_language) {
        formData.append('native_language', updates.native_language);
      }
      if (updates.language_to_learn) {
        formData.append('language_to_learn', updates.language_to_learn);
      }
      if (updates.current_level) {
        formData.append('current_level', updates.current_level);
      }
      if (updates.avatar) {
        formData.append('avatar', {
          uri: updates.avatar.uri,
          type: updates.avatar.mimeType || updates.avatar.type || 'image/jpeg',
          name: updates.avatar.fileName || 'avatar.jpg',
        } as any);
      }

      const updatedProfile = await apiRequest<UserProfile>(profileUrl, 'PATCH', formData);
      if (!updatedProfile) {
        throw new Error("Empty response from profile update");
      }  
      setProfile(updatedProfile);
      showAppAlert({
        title: 'Success',
        message: 'Profile updated',
        type: 'success',
      });
    } catch (error) {
      console.error('Error updating profile:', error);
      showAppAlert({
        title: 'Error',
        message: 'Failed to update profile',
        type: 'error',
      });
    } finally {
      setUpdating(false);
    }
  };

  const handleConnectGoogle = async () => {
    if (linkingGoogle || updating || profile?.is_google_user) {
      return;
    }

    setLinkingGoogle(true);

    try {
      await linkGoogleAccount();

      setProfile((prev) =>
        prev
          ? {
              ...prev,
              is_google_user: true,
            }
          : prev
      );

      showAppAlert({
        title: 'Success',
        message: 'Your Google account has been connected successfully.',
        type: 'success',
      });
    } catch (error) {
      console.error('Error connecting Google account:', error);

      showAppAlert({
        title: 'Google connection failed',
        message: error instanceof Error
          ? error.message
          : 'Unknown error.',
        type: 'error',
      });
    } finally {
      setLinkingGoogle(false);
    }
  };

  const pickImage = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      showAppAlert({
        title: 'Permission required',
        message: 'Permission is required to access the gallery',
        type: 'warning',
      });
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });

    if (!result.canceled && result.assets && result.assets.length > 0) {
      await updateProfile({ avatar: result.assets[0] });
    }
  };

  const handleLanguageSelect = (language: string) => {
    const updates: ProfileUpdates = {};
    if (modalType === 'native') {
      updates.native_language = language;
    } else if (modalType === 'learn') {
      updates.language_to_learn = language;
    }
    updateProfile(updates);
    setShowLanguageModal(false);
  };

  const handleLevelSelect = (level: string) => {
    updateProfile({ current_level: level });
    setShowLevelModal(false);
  };

  const getLabelForValue = (options: SelectOption[], value: string): string => {
    const option = options.find((opt) => opt.value === value);
    return option ? option.label : value;
  };

  const handleSignOut = () => {
    showAppAlert({
      title: 'Logout',
      message: 'Are you sure you want to logout?',
      type: 'warning',
      buttons: [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', onPress: signOut, style: 'destructive' },
      ],
    });
  };

  if (loading) {
    return (
      <LinearGradient colors={['#071426', '#0D1B2A', '#10243A']} style={styles.container}>
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#AFC9E6" />
          <Text style={styles.loadingText}>Loading profile...</Text>
        </View>
        {appAlert}
      </LinearGradient>
    );
  }

  return (
    <LinearGradient colors={['#071426', '#0D1B2A', '#10243A']} style={styles.container}>
      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false}>
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity style={styles.profileAvatarWrapper} onPress={pickImage} activeOpacity={0.85}>
            <LinearGradient
              colors={['#5D83B5', '#355F8F']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.profileAvatarRing}
            >
              <View style={styles.profileAvatarInner}>
                {profile?.avatar_url ? (
                  <Image source={{ uri: profile.avatar_url }} style={styles.profileAvatarImage} />
                ) : (
                  <View style={styles.profileAvatarPlaceholder}>
                    <Ionicons name="person" size={42} color="#DCEBFA" />
                  </View>
                )}
              </View>
            </LinearGradient>

            <View style={styles.profileOnlineDot} />

            <View style={styles.profileAvatarEdit}>
              <LinearGradient
                colors={['#EAF2FF', '#C9DDF3']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.profileAvatarEditGradient}
              >
                <Ionicons name="camera" size={15} color="#0D1B2A" />
              </LinearGradient>
            </View>
          </TouchableOpacity>

          <View style={styles.profileIdentityCard}>
            <View style={styles.profileNameRow}>
              <Text style={styles.profileName}>
                {user?.first_name || user?.username || 'User'}
              </Text>

              <View style={styles.profileVerifiedBadge}>
                <Ionicons name="person" size={10} color="#AFC9E6" />
                <Text style={styles.profileVerifiedText}>PROFILE</Text>
              </View>
            </View>

            {user?.username && user?.first_name && (
              <Text style={styles.profileUsername}>
                @{user.username}
              </Text>
            )}

            <View style={styles.profileEmailRow}>
              <View style={styles.profileEmailIcon}>
                <Ionicons name="mail-outline" size={13} color="#AFC9E6" />
              </View>

              <Text style={styles.profileEmail} numberOfLines={1}>
                {user?.email || 'No email available'}
              </Text>
            </View>
          </View>
        </View>

        {/* Profile Settings */}
        <View style={styles.settingsContainer}>
          <Text style={styles.sectionTitle}>Study Settings</Text>

          {/* Native Language */}
          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => {
              setModalType('native');
              setShowLanguageModal(true);
            }}
          >
            <View style={styles.settingIcon}>
              <Ionicons name="globe-outline" size={22} color="#AFC9E6" />
            </View>
            <View style={styles.settingContent}>
              <Text style={styles.settingLabel}>Native language</Text>
              <Text style={styles.settingValue}>
                {profile?.native_language
                  ? getLabelForValue(LANGUAGE_OPTIONS, profile.native_language)
                  : 'Not selected'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(220,235,250,0.45)" />
          </TouchableOpacity>

          {/* Language to Learn */}
          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => {
              setModalType('learn');
              setShowLanguageModal(true);
            }}
          >
            <View style={styles.settingIcon}>
              <Ionicons name="book-outline" size={22} color="#AFC9E6" />
            </View>
            <View style={styles.settingContent}>
              <Text style={styles.settingLabel}>Language being studied</Text>
              <Text style={styles.settingValue}>
                {profile?.language_to_learn
                  ? getLabelForValue(LANGUAGE_OPTIONS, profile.language_to_learn)
                  : 'Not selected'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(220,235,250,0.45)" />
          </TouchableOpacity>

          {/* Current Level */}
          <TouchableOpacity
            style={styles.settingItem}
            onPress={() => setShowLevelModal(true)}
          >
            <View style={styles.settingIcon}>
              <Ionicons name="bar-chart-outline" size={22} color="#AFC9E6" />
            </View>
            <View style={styles.settingContent}>
              <Text style={styles.settingLabel}>Current level</Text>
              <Text style={styles.settingValue}>
                {profile?.current_level
                  ? getLabelForValue(LEVEL_OPTIONS, profile.current_level)
                  : 'Not selected'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="rgba(220,235,250,0.45)" />
          </TouchableOpacity>
        </View>

        {/* Account Info */}
        <View style={styles.settingsContainer}>
          <Text style={styles.sectionTitle}>Account Information</Text>

          <View style={styles.settingItem}>
            <View style={styles.settingIcon}>
              <Ionicons name="calendar-outline" size={22} color="#AFC9E6" />
            </View>
            <View style={styles.settingContent}>
              <Text style={styles.settingLabel}>Registration date</Text>
              <Text style={styles.settingValue}>
                {profile?.created_at
                  ? new Date(profile.created_at).toLocaleDateString('ru-RU')
                  : 'Unknown'}
              </Text>
            </View>
          </View>

          <View style={styles.settingItem}>
            <View style={styles.settingIcon}>
              <Ionicons name="logo-google" size={22} color="#AFC9E6" />
            </View>

            <View style={styles.settingContent}>
              <Text style={styles.settingLabel}>Google account</Text>

              <Text
                style={[
                  styles.settingValue,
                  profile?.is_google_user && styles.googleConnectedText,
                ]}
              >
                {profile?.is_google_user ? 'Connected' : 'Not connected'}
              </Text>
            </View>

            {!profile?.is_google_user && (
              <TouchableOpacity
                style={[
                  styles.googleConnectButton,
                  linkingGoogle && styles.disabledButton,
                ]}
                onPress={handleConnectGoogle}
                disabled={linkingGoogle || updating}
                activeOpacity={0.85}
              >
                {linkingGoogle ? (
                  <ActivityIndicator size="small" color="#F4F8FF" />
                ) : (
                  <>
                    <Ionicons name="link-outline" size={15} color="#F4F8FF" />
                    <Text style={styles.googleConnectButtonText}>
                      Connect
                    </Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* FlashLingo integration */}
        <View style={styles.settingsContainer}>
          <Text style={styles.sectionTitle}>Integrations</Text>

          <View style={[styles.settingItem, styles.flashLingoSettingItem]}>
            <View style={styles.settingIcon}>
              <Ionicons name="flash-outline" size={22} color="#AFC9E6" />
            </View>

            <View style={styles.settingContent}>
              <Text style={styles.settingLabel}>FlashLingo</Text>
              <Text
                style={[
                  styles.settingValue,
                  flashLingoStatus?.connected && styles.googleConnectedText,
                ]}
              >
                {flashLingoStatusLoading && flashLingoStatus === null
                  ? 'Checking connection…'
                  : flashLingoStatusError
                    ? 'Status unavailable'
                    : flashLingoStatus?.connected
                      ? 'Connected'
                      : 'Not connected'}
              </Text>
            </View>

            {!flashLingoStatusLoading && flashLingoStatus ? (
              flashLingoStatus.connected ? (
                <TouchableOpacity
                  style={[
                    styles.googleConnectButton,
                    styles.flashLingoDisconnectButton,
                    (flashLingoAction !== null || flashLingoStatusLoading) &&
                      styles.disabledButton,
                  ]}
                  onPress={handleDisconnectFlashLingo}
                  disabled={flashLingoAction !== null || flashLingoStatusLoading}
                  activeOpacity={0.85}
                >
                  {flashLingoAction === 'disconnect' ? (
                    <ActivityIndicator size="small" color="#F4F8FF" />
                  ) : (
                    <>
                      <Ionicons name="unlink-outline" size={15} color="#F4F8FF" />
                      <Text style={styles.googleConnectButtonText}>
                        Disconnect
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[
                    styles.googleConnectButton,
                    (flashLingoAction !== null || flashLingoStatusLoading) &&
                      styles.disabledButton,
                  ]}
                  onPress={() => {
                    void handleConnectFlashLingo();
                  }}
                  disabled={flashLingoAction !== null || flashLingoStatusLoading}
                  activeOpacity={0.85}
                >
                  {flashLingoAction === 'connect' ? (
                    <ActivityIndicator size="small" color="#F4F8FF" />
                  ) : (
                    <>
                      <Ionicons name="link-outline" size={15} color="#F4F8FF" />
                      <Text style={styles.googleConnectButtonText}>
                        Connect
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )
            ) : null}
          </View>

          {flashLingoStatusError && !flashLingoStatusLoading ? (
            <View style={styles.flashLingoStatusErrorRow}>
              <Text style={styles.flashLingoStatusErrorText}>
                {flashLingoStatusError}
              </Text>
              <TouchableOpacity
                style={styles.flashLingoRetryButton}
                onPress={() => {
                  void loadFlashLingoStatus();
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.flashLingoRetryText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          <Text style={styles.flashLingoHint}>
            Words you add while reading are sent to your connected FlashLingo account.
          </Text>
        </View>

        <ReadingActivitySection />

        {/* Sign Out Button */}
        <TouchableOpacity style={styles.signOutButton} onPress={handleSignOut}>
          <Ionicons name="log-out-outline" size={24} color="#E99DA5" />
          <Text style={styles.signOutText}>Logout</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* Language Selection Modal */}
      <Modal
        visible={showLanguageModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowLanguageModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderText}>
                <Text style={styles.modalTitle}>
                  {modalType === 'native' ? 'Native language' : 'Language being studied'}
                </Text>
                <Text style={styles.modalSubtitle}>
                  Choose the language you want to use
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setShowLanguageModal(false)}
              >
                <Ionicons name="close" size={22} color="#C6D9ED" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {LANGUAGE_OPTIONS.map((option) => {
                const isSelected =
                  modalType === 'native'
                    ? profile?.native_language === option.value
                    : profile?.language_to_learn === option.value;

                return (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.modalItem,
                      isSelected && styles.modalItemSelected,
                    ]}
                    onPress={() => handleLanguageSelect(option.value)}
                    activeOpacity={0.8}
                  >
                    <View
                      style={[
                        styles.modalItemBadge,
                        isSelected && styles.modalItemBadgeSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modalItemBadgeText,
                          isSelected && styles.modalItemBadgeTextSelected,
                        ]}
                      >
                        {option.value.toUpperCase()}
                      </Text>
                    </View>

                    <View style={styles.modalItemContent}>
                      <Text
                        style={[
                          styles.modalItemText,
                          isSelected && styles.modalItemTextSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                      <Text style={styles.modalItemHint}>
                        {isSelected ? 'Currently selected' : 'Tap to select'}
                      </Text>
                    </View>

                    {isSelected && (
                      <View style={styles.modalSelectedIcon}>
                        <Ionicons name="checkmark" size={18} color="#EAF2FF" />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowLanguageModal(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.modalCancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Level Selection Modal */}
      <Modal
        visible={showLevelModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowLevelModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderText}>
                <Text style={styles.modalTitle}>Current level</Text>
                <Text style={styles.modalSubtitle}>
                  Choose your current language level
                </Text>
              </View>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setShowLevelModal(false)}
              >
                <Ionicons name="close" size={22} color="#C6D9ED" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalList} showsVerticalScrollIndicator={false}>
              {LEVEL_OPTIONS.map((option) => {
                const isSelected = profile?.current_level === option.value;
                const levelDescription = option.label.substring(
                  option.label.indexOf('-') + 1
                ).trim();

                return (
                  <TouchableOpacity
                    key={option.value}
                    style={[
                      styles.modalItem,
                      isSelected && styles.modalItemSelected,
                    ]}
                    onPress={() => handleLevelSelect(option.value)}
                    activeOpacity={0.8}
                  >
                    <View
                      style={[
                        styles.modalItemBadge,
                        styles.levelBadge,
                        isSelected && styles.modalItemBadgeSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.modalItemBadgeText,
                          styles.levelBadgeText,
                          isSelected && styles.modalItemBadgeTextSelected,
                        ]}
                      >
                        {option.value}
                      </Text>
                    </View>

                    <View style={styles.modalItemContent}>
                      <Text
                        style={[
                          styles.modalItemText,
                          isSelected && styles.modalItemTextSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                      <Text style={styles.modalItemHint}>
                        {isSelected ? 'Currently selected' : levelDescription}
                      </Text>
                    </View>

                    {isSelected && (
                      <View style={styles.modalSelectedIcon}>
                        <Ionicons name="checkmark" size={18} color="#EAF2FF" />
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={styles.modalCancelButton}
              onPress={() => setShowLevelModal(false)}
              activeOpacity={0.8}
            >
              <Text style={styles.modalCancelButtonText}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {appAlert}

      {/* Loading Overlay */}
      {updating && (
        <View style={styles.uploadingOverlay}>
          <View style={styles.uploadingContainer}>
            <ActivityIndicator size="large" color="#AFC9E6" />
            <Text style={styles.uploadingText}>Updating...</Text>
          </View>
        </View>
      )}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scrollView: {
    flex: 1,
  },
  header: {
    alignItems: 'center',
    paddingTop: 60,
    paddingBottom: 30,
    paddingHorizontal: 20,
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 20,
  },
  avatar: {
    width: width * 0.25,
    height: width * 0.25,
    borderRadius: (width * 0.25) / 2,
    borderWidth: 3,
    borderColor: 'rgba(175,201,230,0.45)',
  },
  avatarPlaceholder: {
    width: width * 0.25,
    height: width * 0.25,
    borderRadius: (width * 0.25) / 2,
    backgroundColor: '#16263B',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 3,
    borderColor: 'rgba(175,201,230,0.35)',
  },
  avatarEditIcon: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EAF2FF',
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 5,
    elevation: 5,
  },
  userName: {
    fontSize: 24,
    fontWeight: '700',
    color: '#F4F8FF',
    marginBottom: 5,
  },
  userEmail: {
    fontSize: 15,
    color: 'rgba(220,235,250,0.68)',
  },
  settingsContainer: {
    backgroundColor: '#0F1D2F',
    borderRadius: 16,
    marginHorizontal: 20,
    marginBottom: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.16)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
    elevation: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#EAF2FF',
    marginBottom: 14,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(175,201,230,0.08)',
  },
  settingIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: 'rgba(66,106,154,0.22)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.16)',
  },
  settingContent: {
    flex: 1,
  },
  settingLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#F2F7FD',
    marginBottom: 3,
  },
  settingValue: {
    fontSize: 14,
    color: 'rgba(220,235,250,0.62)',
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(183,69,82,0.12)',
    borderRadius: 12,
    paddingVertical: 15,
    marginHorizontal: 20,
    marginBottom: 100,
    borderWidth: 1,
    borderColor: 'rgba(233,157,165,0.22)',
  },
  signOutText: {
    color: '#E99DA5',
    fontSize: 16,
    fontWeight: '600',
    marginLeft: 10,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#DCEBFA',
    fontSize: 16,
    marginTop: 10,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(2,8,18,0.72)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#0D1B2A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '82%',
    paddingTop: 20,
    paddingBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.18)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 16,
  },
  modalHeaderText: {
    flex: 1,
    paddingRight: 15,
  },
  modalTitle: {
    fontSize: 21,
    fontWeight: '700',
    color: '#F4F8FF',
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 13,
    color: 'rgba(220,235,250,0.55)',
  },
  modalCloseButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.1)',
  },
  modalList: {
    maxHeight: 420,
    paddingHorizontal: 20,
  },
  modalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 68,
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 10,
    backgroundColor: '#16263B',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.12)',
  },
  modalItemSelected: {
    backgroundColor: 'rgba(66,106,154,0.25)',
    borderColor: 'rgba(121,165,218,0.5)',
    shadowColor: '#426A9A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.18,
    shadowRadius: 6,
    elevation: 3,
  },
  modalItemBadge: {
    width: 46,
    height: 46,
    borderRadius: 13,
    backgroundColor: '#0F1D2F',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.12)',
  },
  modalItemBadgeSelected: {
    backgroundColor: '#426A9A',
    borderColor: 'rgba(220,235,250,0.28)',
  },
  levelBadge: {
    width: 50,
  },
  modalItemBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#AFC9E6',
  },
  modalItemBadgeTextSelected: {
    color: '#F4F8FF',
  },
  levelBadgeText: {
    fontSize: 14,
  },
  modalItemContent: {
    flex: 1,
    justifyContent: 'center',
  },
  modalItemText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#E5EEF8',
    marginBottom: 3,
  },
  modalItemTextSelected: {
    color: '#F7FAFE',
  },
  modalItemHint: {
    fontSize: 12,
    color: 'rgba(220,235,250,0.45)',
  },
  modalSelectedIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(66,106,154,0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 10,
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.18)',
  },
  modalCancelButton: {
    marginHorizontal: 20,
    marginTop: 4,
    paddingVertical: 15,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(175,201,230,0.1)',
  },
  modalCancelButtonText: {
    color: '#BFD2E6',
    fontSize: 16,
    fontWeight: '600',
  },
  uploadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(2,8,18,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  uploadingContainer: {
    backgroundColor: '#16263B',
    borderRadius: 16,
    padding: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.2)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 5,
  },
  uploadingText: {
    color: '#DCEBFA',
    fontSize: 16,
    fontWeight: '600',
    marginTop: 15,
  },

  // --- НОВЫЕ СТИЛИ ПРОФИЛЯ ---
  profileAvatarWrapper: {
    position: 'relative',
    marginBottom: 18,
  },
  profileAvatarRing: {
    width: width * 0.29,
    height: width * 0.29,
    borderRadius: (width * 0.29) / 2,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 3,
    shadowColor: '#426A9A',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
    elevation: 6,
  },
  profileAvatarInner: {
    width: '100%',
    height: '100%',
    borderRadius: (width * 0.29) / 2,
    backgroundColor: '#0D1B2A',
    padding: 3,
  },
  profileAvatarImage: {
    width: '100%',
    height: '100%',
    borderRadius: (width * 0.29) / 2,
  },
  profileAvatarPlaceholder: {
    flex: 1,
    borderRadius: (width * 0.29) / 2,
    backgroundColor: '#16263B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileOnlineDot: {
    position: 'absolute',
    right: 7,
    bottom: 7,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    backgroundColor: '#7FCF9A',
    borderWidth: 2,
    borderColor: '#10243A',
  },
  profileAvatarEdit: {
    position: 'absolute',
    right: -2,
    bottom: -1,
    width: 35,
    height: 35,
    borderRadius: 12,
    padding: 2,
    backgroundColor: 'rgba(175,201,230,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.16)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
    elevation: 5,
  },
  profileAvatarEditGradient: {
    flex: 1,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileIdentityCard: {
    width: '100%',
    alignItems: 'center',
    marginTop: 2,
  },
  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: {
    fontSize: 25,
    fontWeight: '800',
    color: '#F4F8FF',
    textAlign: 'center',
    letterSpacing: 0.1,
  },
  profileVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 8,
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(66,106,154,0.18)',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.16)',
  },
  profileVerifiedText: {
    fontSize: 8,
    fontWeight: '800',
    color: '#AFC9E6',
    marginLeft: 4,
    letterSpacing: 0.6,
  },
  profileUsername: {
    fontSize: 13,
    fontWeight: '600',
    color: 'rgba(220,235,250,0.48)',
    marginTop: 4,
  },
  profileEmailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    backgroundColor: 'rgba(15,29,47,0.72)',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.1)',
    maxWidth: '92%',
  },
  profileEmailIcon: {
    width: 23,
    height: 23,
    borderRadius: 7,
    backgroundColor: 'rgba(66,106,154,0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 7,
  },
  profileEmail: {
    fontSize: 13,
    color: 'rgba(220,235,250,0.66)',
    flexShrink: 1,
  },
    googleConnectedText: {
    color: '#7FCF9A',
    fontWeight: '600',
  },

  googleConnectButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#355F8F',
    borderRadius: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    marginLeft: 8,
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.16)',
  },

  googleConnectButtonText: {
    color: '#F4F8FF',
    fontSize: 13,
    fontWeight: '700',
    marginLeft: 6,
  },
  disabledButton: {
    opacity: 0.6,
  },
  flashLingoSettingItem: {
    borderBottomWidth: 0,
  },
  flashLingoDisconnectButton: {
    backgroundColor: 'rgba(183,69,82,0.16)',
    borderColor: 'rgba(233,157,165,0.28)',
  },
  flashLingoStatusErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
    gap: 10,
  },
  flashLingoStatusErrorText: {
    flex: 1,
    fontSize: 13,
    color: '#E99DA5',
  },
  flashLingoRetryButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: 'rgba(66,106,154,0.25)',
  },
  flashLingoRetryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#AFC9E6',
  },
  flashLingoHint: {
    fontSize: 12,
    color: 'rgba(220,235,250,0.45)',
    marginTop: 8,
    lineHeight: 17,
  },
});