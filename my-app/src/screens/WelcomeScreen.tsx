import React, { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { NativeStackScreenProps } from "@react-navigation/native-stack";

import { RootStackParamList } from "../navigation/types";

const { width } = Dimensions.get("window");

type Props = NativeStackScreenProps<RootStackParamList, "Welcome">;

export default function WelcomeScreen({ navigation }: Props) {
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 1200,
      useNativeDriver: true,
    }).start();
  }, [fadeAnim]);

  return (
    <LinearGradient
      colors={["#071426", "#0D1B2A", "#10243A"]}
      style={styles.container}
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

        <Text style={styles.title}>Booklingo</Text>

        <Text style={styles.subtitle}>
          Learn languages through reading
        </Text>

        <View style={styles.decorator} />
      </Animated.View>

      <View style={styles.buttonContainer}>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => navigation.navigate("Login")}
          activeOpacity={0.85}
        >
          <LinearGradient
            colors={["#527BAE", "#355F8F"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.primaryButtonGradient}
          >
            <Text style={styles.primaryButtonText}>
              Login
            </Text>
          </LinearGradient>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.secondaryButton}
          onPress={() => navigation.navigate("Register")}
          activeOpacity={0.85}
        >
          <Text style={styles.secondaryButtonText}>
            Register
          </Text>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "space-between",
    alignItems: "center",
  },

  header: {
    marginTop: 100,
    alignItems: "center",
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

  buttonContainer: {
    width: "100%",
    paddingHorizontal: 20,
    marginBottom: 60,
  },

  primaryButton: {
    borderRadius: 30,
    marginBottom: 15,
    overflow: "hidden",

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
    letterSpacing: 0.2,
  },

  secondaryButton: {
    backgroundColor: "rgba(15,29,47,0.42)",
    borderWidth: 1,
    borderColor: "rgba(175,201,230,0.3)",
    paddingVertical: 14,
    borderRadius: 30,
    alignItems: "center",
  },

  secondaryButtonText: {
    color: "#DCEBFA",
    fontSize: 18,
    fontWeight: "600",
  },
});
