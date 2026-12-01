import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Dimensions,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useAuth } from '../contexts/AuthContext';
import { useAppAlert } from '../components/AppAlert';

import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

const { width } = Dimensions.get('window');

export default function LoginScreen({ navigation }: Props) {
  const { signIn, signInWithGoogle } = useAuth();
  const { showAppAlert, appAlert } = useAppAlert();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const isBusy = loading || googleLoading;

  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 800,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      showAppAlert({
        title: 'Missing information',
        message: 'Please enter your email and password.',
        type: 'warning',
      });
      return;
    }

    setLoading(true);

    try {
      await signIn({
        email,
        password,
      });
    } catch (error) {
      showAppAlert({
        title: 'Login failed',
        message: error instanceof Error ? error.message : 'Unknown error.',
        type: 'error',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);

    try {
      await signInWithGoogle();
    } catch (error) {
      showAppAlert({
        title: 'Google sign-in failed',
        message: error instanceof Error ? error.message : 'Unknown error.',
        type: 'error',
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <LinearGradient
      colors={['#071426', '#0D1B2A', '#10243A']}
      style={styles.container}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.inner}
      >
        <Animated.View style={[styles.header, { opacity: fadeAnim }]}>
          <View style={styles.logoOuter}>
            <LinearGradient
              colors={['#4F78A9', '#355F8F']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoCircle}
            >
              <View style={styles.logoInner}>
                <Text style={styles.logoIcon}>📖</Text>
              </View>
            </LinearGradient>
          </View>

          <Text style={styles.title}>Booklingo</Text>
          <Text style={styles.subtitle}>Welcome Back</Text>
          <View style={styles.decorator} />
        </Animated.View>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="rgba(220,235,250,0.38)"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="rgba(220,235,250,0.38)"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <TouchableOpacity
            style={[styles.primaryButton, isBusy && styles.disabledButton]}
            onPress={handleLogin}
            disabled={isBusy}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator color="#F4F8FF" />
            ) : (
              <LinearGradient
                colors={['#527BAE', '#355F8F']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryButtonGradient}
              >
                <Text style={styles.primaryButtonText}>Login</Text>
              </LinearGradient>
            )}
          </TouchableOpacity>

          <View style={styles.separator}>
            <View style={styles.separatorLine} />
            <Text style={styles.separatorText}>OR</Text>
            <View style={styles.separatorLine} />
          </View>

          <TouchableOpacity
            style={[styles.googleButton, isBusy && styles.disabledButton]}
            onPress={handleGoogleLogin}
            disabled={isBusy}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator color="#10243A" />
            ) : (
              <>
                <Text style={styles.googleButtonIcon}>G</Text>
                <Text style={styles.googleButtonText}>
                  Continue with Google
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() => navigation.navigate('Register')}
            disabled={isBusy}
            activeOpacity={0.8}
          >
            <Text style={styles.secondaryButtonText}>
              Don't have an account? Register
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {appAlert}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  inner: {
    flex: 1,
    width: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },

  header: {
    alignItems: 'center',
    marginBottom: 40,
  },

  logoOuter: {
    width: width * 0.3,
    height: width * 0.3,
    borderRadius: (width * 0.3) / 2,
    padding: 4,
    backgroundColor: 'rgba(121,165,218,0.16)',

    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 6,
    },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 7,
  },

  logoCircle: {
    flex: 1,
    borderRadius: (width * 0.3) / 2,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.16)',
  },

  logoInner: {
    width: '88%',
    height: '88%',
    borderRadius: (width * 0.3) / 2,
    backgroundColor: 'rgba(7,20,38,0.38)',
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.1)',
  },

  logoIcon: {
    fontSize: 44,
  },

  title: {
    fontSize: 36,
    color: '#F4F8FF',
    fontWeight: '800',
    letterSpacing: 1,
    marginTop: 2,
  },

  subtitle: {
    fontSize: 16,
    color: 'rgba(220,235,250,0.68)',
    marginTop: 8,
  },

  decorator: {
    width: 55,
    height: 2,
    borderRadius: 1,
    backgroundColor: 'rgba(175,201,230,0.35)',
    marginTop: 16,
  },

  form: {
    width: '100%',
  },

  input: {
    backgroundColor: '#0F1D2F',
    borderRadius: 30,
    paddingHorizontal: 20,
    paddingVertical: 14,
    marginBottom: 15,
    fontSize: 16,
    color: '#F2F7FD',
    borderWidth: 1,
    borderColor: 'rgba(121,165,218,0.16)',
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 3,
    },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 3,
  },

  primaryButton: {
    borderRadius: 30,
    overflow: 'hidden',
    marginTop: 10,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.25,
    shadowRadius: 7,
    elevation: 5,
  },

  primaryButtonGradient: {
    paddingVertical: 15,
    borderRadius: 30,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.16)',
  },

  primaryButtonText: {
    color: '#F4F8FF',
    fontSize: 18,
    fontWeight: '700',
  },

  disabledButton: {
    opacity: 0.6,
  },

  separator: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 22,
    marginBottom: 18,
  },

  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: 'rgba(220,235,250,0.2)',
  },

  separatorText: {
    color: 'rgba(220,235,250,0.5)',
    fontSize: 12,
    fontWeight: '600',
    marginHorizontal: 14,
    letterSpacing: 1,
  },

  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F4F8FF',
    borderRadius: 30,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: 'rgba(220,235,250,0.3)',
  },

  googleButtonIcon: {
    color: '#4285F4',
    fontSize: 19,
    fontWeight: '800',
    marginRight: 10,
  },

  googleButtonText: {
    color: '#10243A',
    fontSize: 16,
    fontWeight: '700',
  },

  secondaryButton: {
    marginTop: 20,
  },

  secondaryButtonText: {
    color: '#DCEBFA',
    fontSize: 14,
    textDecorationLine: 'underline',
  },
});