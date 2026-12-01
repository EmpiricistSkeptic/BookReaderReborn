import React, { useState, useRef, useEffect } from "react";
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
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { useAuth } from '../contexts/AuthContext';
import { useAppAlert } from '../components/AppAlert';
import { RootStackParamList } from "../navigation/types";

const { width } = Dimensions.get("window");

type Props = NativeStackScreenProps<
  RootStackParamList,
  "Register"
>;

interface RegisterForm {
  email: string;
  username: string;
  password: string;
}

export default function RegisterScreen({
  navigation,
}: Props) {
  const { signUp, signInWithGoogle } = useAuth();
  const { showAppAlert, appAlert } = useAppAlert();

  const [formData, setFormData] = useState<RegisterForm>({
    email: "",
    username: "",
    password: "",
  });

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

  const handleChange = (
    field: keyof RegisterForm,
    value: string
  ) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const handleRegister = async () => {
    const { email, username, password } = formData;

    if (!email || !username || !password) {
      showAppAlert({
        title: "Missing information",
        message: "Please fill in all fields.",
        type: "warning",
      });
      return;
    }

    setLoading(true);

    try {
      await signUp({
        email,
        username,
        password,
      });
    } catch (error) {
      showAppAlert({
        title: "Registration failed",
        message: error instanceof Error
          ? error.message
          : "Unknown error.",
        type: "error",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleRegister = async () => {
    setGoogleLoading(true);

    try {
      await signInWithGoogle();
    } catch (error) {
      showAppAlert({
        title: "Google sign-in failed",
        message: error instanceof Error
          ? error.message
          : "Unknown error.",
        type: "error",
      });
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <LinearGradient
      colors={["#071426", "#0D1B2A", "#10243A"]}
      style={styles.container}
    >
      <KeyboardAvoidingView
        behavior={
          Platform.OS === "ios"
            ? "padding"
            : "height"
        }
        style={styles.inner}
      >
        <Animated.View
          style={[
            styles.header,
            {
              opacity: fadeAnim,
            },
          ]}
        >
          <View style={styles.logoOuter}>
            <LinearGradient
              colors={["#4F78A9", "#355F8F"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logoCircle}
            >
              <View style={styles.logoInner}>
                <Text style={styles.logoIcon}>📖</Text>
              </View>
            </LinearGradient>
          </View>

          <Text style={styles.title}>
            Booklingo
          </Text>

          <Text style={styles.subtitle}>
            Create your account
          </Text>

          <View style={styles.decorator} />
        </Animated.View>

        <View style={styles.form}>
          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="rgba(220,235,250,0.38)"
            keyboardType="email-address"
            autoCapitalize="none"
            value={formData.email}
            onChangeText={(text) =>
              handleChange("email", text)
            }
          />

          <TextInput
            style={styles.input}
            placeholder="Username"
            placeholderTextColor="rgba(220,235,250,0.38)"
            autoCapitalize="none"
            value={formData.username}
            onChangeText={(text) =>
              handleChange("username", text)
            }
          />

          <TextInput
            style={styles.input}
            placeholder="Password"
            placeholderTextColor="rgba(220,235,250,0.38)"
            secureTextEntry
            autoCapitalize="none"
            value={formData.password}
            onChangeText={(text) =>
              handleChange("password", text)
            }
          />

          <TouchableOpacity
            style={[
              styles.primaryButton,
              isBusy && styles.disabledButton,
            ]}
            onPress={handleRegister}
            disabled={isBusy}
            activeOpacity={0.85}
          >
            {loading ? (
              <ActivityIndicator
                color="#F4F8FF"
              />
            ) : (
              <LinearGradient
                colors={["#527BAE", "#355F8F"]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.primaryButtonGradient}
              >
                <Text
                  style={
                    styles.primaryButtonText
                  }
                >
                  Register
                </Text>
              </LinearGradient>
            )}
          </TouchableOpacity>

          <View style={styles.separator}>
            <View style={styles.separatorLine} />

            <Text style={styles.separatorText}>
              OR
            </Text>

            <View style={styles.separatorLine} />
          </View>

          <TouchableOpacity
            style={[
              styles.googleButton,
              isBusy && styles.disabledButton,
            ]}
            onPress={handleGoogleRegister}
            disabled={isBusy}
            activeOpacity={0.85}
          >
            {googleLoading ? (
              <ActivityIndicator color="#10243A" />
            ) : (
              <>
                <Text style={styles.googleButtonIcon}>
                  G
                </Text>

                <Text style={styles.googleButtonText}>
                  Continue with Google
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryButton}
            onPress={() =>
              navigation.navigate("Login")
            }
            disabled={isBusy}
            activeOpacity={0.8}
          >
            <Text
              style={
                styles.secondaryButtonText
              }
            >
              Already have an account? Login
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
    justifyContent: "space-between",
    alignItems: "center",
  },

  inner: {
    flex: 1,
    width: "100%",
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 20,
  },

  header: {
    alignItems: "center",
    marginBottom: 40,
  },

  logoOuter: {
    width: width * 0.3,
    height: width * 0.3,
    borderRadius: (width * 0.3) / 2,
    padding: 4,
    backgroundColor: "rgba(121,165,218,0.16)",

    shadowColor: "#000",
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
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(220,235,250,0.16)",
  },

  logoInner: {
    width: "88%",
    height: "88%",
    borderRadius: (width * 0.3) / 2,
    backgroundColor: "rgba(7,20,38,0.38)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(220,235,250,0.1)",
  },

  logoIcon: {
    fontSize: 44,
  },

  title: {
    fontSize: 36,
    color: "#F4F8FF",
    fontWeight: "800",
    letterSpacing: 1,
    marginTop: 2,
  },

  subtitle: {
    fontSize: 16,
    color: "rgba(220,235,250,0.68)",
    marginTop: 8,
  },

  decorator: {
    width: 55,
    height: 2,
    borderRadius: 1,
    backgroundColor: "rgba(175,201,230,0.35)",
    marginTop: 16,
  },

  form: {
    width: "100%",
  },

  input: {
    backgroundColor: "#0F1D2F",
    borderRadius: 30,
    paddingHorizontal: 20,
    paddingVertical: 14,
    marginBottom: 15,
    fontSize: 16,
    color: "#F2F7FD",
    borderWidth: 1,
    borderColor: "rgba(121,165,218,0.16)",

    shadowColor: "#000",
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
    overflow: "hidden",
    paddingVertical: 0,
    alignItems: "center",
    marginTop: 10,

    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.25,
    shadowRadius: 7,
    elevation: 5,
  },

  primaryButtonGradient: {
    width: "100%",
    paddingVertical: 15,
    borderRadius: 30,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "rgba(220,235,250,0.16)",
  },

  primaryButtonText: {
    color: "#F4F8FF",
    fontSize: 18,
    fontWeight: "700",
  },

  disabledButton: {
    opacity: 0.6,
  },

  separator: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 22,
    marginBottom: 18,
  },

  separatorLine: {
    flex: 1,
    height: 1,
    backgroundColor: "rgba(220,235,250,0.2)",
  },

  separatorText: {
    color: "rgba(220,235,250,0.5)",
    fontSize: 12,
    fontWeight: "600",
    marginHorizontal: 14,
    letterSpacing: 1,
  },

  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4F8FF",
    borderRadius: 30,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: "rgba(220,235,250,0.3)",
  },

  googleButtonIcon: {
    color: "#4285F4",
    fontSize: 19,
    fontWeight: "800",
    marginRight: 10,
  },

  googleButtonText: {
    color: "#10243A",
    fontSize: 16,
    fontWeight: "700",
  },

  secondaryButton: {
    marginTop: 20,
  },

  secondaryButtonText: {
    color: "#DCEBFA",
    fontSize: 14,
    textDecorationLine: "underline",
  },
});