
import React, { useCallback, useState } from "react";

import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
} from "react-native";

import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

// ============================================================
// TYPES
// ============================================================

export type AppAlertType =
  | "info"
  | "success"
  | "warning"
  | "error";

export type AppAlertButtonStyle =
  | "default"
  | "cancel"
  | "destructive";

export interface AppAlertButton {
  text: string;
  style?: AppAlertButtonStyle;
  onPress?: () => void;
}

export interface AppAlertOptions {
  title: string;
  message: string;
  type?: AppAlertType;
  buttons?: AppAlertButton[];
}

interface AppAlertProps {
  visible: boolean;
  options: AppAlertOptions | null;
  onClose: () => void;
}

// ============================================================
// ALERT APPEARANCE
// ============================================================

const ALERT_APPEARANCE: Record<
  AppAlertType,
  {
    icon: keyof typeof Ionicons.glyphMap;
    color: string;
    background: string;
    border: string;
  }
> = {
  info: {
    icon: "information-circle-outline",
    color: "#A9CCFF",
    background: "rgba(111,168,255,0.12)",
    border: "rgba(145,197,255,0.20)",
  },

  success: {
    icon: "checkmark-circle-outline",
    color: "#75E5A2",
    background: "rgba(85,217,138,0.12)",
    border: "rgba(85,217,138,0.20)",
  },

  warning: {
    icon: "alert-circle-outline",
    color: "#F0C77A",
    background: "rgba(240,199,122,0.12)",
    border: "rgba(240,199,122,0.20)",
  },

  error: {
    icon: "close-circle-outline",
    color: "#F08F9B",
    background: "rgba(220,100,115,0.12)",
    border: "rgba(220,100,115,0.20)",
  },
};

// ============================================================
// APP ALERT COMPONENT
// ============================================================

const AppAlert: React.FC<AppAlertProps> = ({
  visible,
  options,
  onClose,
}) => {
  if (!options) return null;

  const type = options.type || "info";
  const appearance = ALERT_APPEARANCE[type];

  const buttons = options.buttons?.length
    ? options.buttons
    : [{ text: "OK", style: "default" as const }];

  const handleButtonPress = (
    button: AppAlertButton
  ) => {
    onClose();
    button.onPress?.();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={styles.alertCard}>
          <LinearGradient
            colors={["#1B3554", "#10243A"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.alertContent}
          >
            {/* HEADER */}

            <View style={styles.alertHeader}>
              <View
                style={[
                  styles.alertIcon,
                  {
                    backgroundColor:
                      appearance.background,
                    borderColor:
                      appearance.border,
                  },
                ]}
              >
                <Ionicons
                  name={appearance.icon}
                  size={25}
                  color={appearance.color}
                />
              </View>

              <View style={styles.alertTitleContainer}>
                <Text style={styles.alertTitle}>
                  {options.title}
                </Text>
              </View>
            </View>

            {/* MESSAGE */}

            <Text style={styles.alertMessage}>
              {options.message}
            </Text>

            {/* ACTION BUTTONS */}

            <View style={styles.alertButtons}>
              {buttons.map((button, index) => (
                <TouchableOpacity
                  key={`${button.text}-${index}`}
                  activeOpacity={0.8}
                  onPress={() =>
                    handleButtonPress(button)
                  }
                  style={[
                    styles.alertButton,
                    button.style === "cancel" &&
                      styles.cancelButton,
                    button.style === "destructive" &&
                      styles.destructiveButton,
                    (!button.style ||
                      button.style === "default") &&
                      styles.defaultButton,
                  ]}
                >
                  <Text
                    style={[
                      styles.alertButtonText,
                      button.style === "cancel" &&
                        styles.cancelButtonText,
                    ]}
                  >
                    {button.text}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </LinearGradient>
        </View>
      </View>
    </Modal>
  );
};

// ============================================================
// APP ALERT HOOK
// ============================================================

export function useAppAlert() {
  const [options, setOptions] =
    useState<AppAlertOptions | null>(null);

  const showAppAlert = useCallback(
    (alertOptions: AppAlertOptions) => {
      setOptions(alertOptions);
    },
    []
  );

  const hideAppAlert = useCallback(() => {
    setOptions(null);
  }, []);

  const appAlert = (
    <AppAlert
      visible={options !== null}
      options={options}
      onClose={hideAppAlert}
    />
  );

  return {
    showAppAlert,
    hideAppAlert,
    appAlert,
  };
}

// ============================================================
// STYLES
// ============================================================

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "rgba(3,10,20,0.76)",
    paddingHorizontal: 28,
  },

  alertCard: {
    width: "100%",
    maxWidth: 360,
    borderRadius: 20,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(145,184,231,0.25)",
    shadowColor: "#000",
    shadowOffset: {
      width: 0,
      height: 10,
    },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 15,
  },

  alertContent: {
    padding: 21,
  },

  alertHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },

  alertIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 1,
  },

  alertTitleContainer: {
    flex: 1,
  },

  alertTitle: {
    color: "#F4F8FF",
    fontSize: 18,
    fontWeight: "700",
    letterSpacing: 0.15,
  },

  alertMessage: {
    color: "rgba(215,226,240,0.78)",
    fontSize: 14,
    lineHeight: 21,
    marginTop: 17,
  },

  alertButtons: {
    flexDirection: "row",
    gap: 10,
    marginTop: 23,
  },

  alertButton: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 10,
    borderWidth: 1,
  },

  cancelButton: {
    backgroundColor: "rgba(255,255,255,0.055)",
    borderColor: "rgba(255,255,255,0.09)",
  },

  defaultButton: {
    backgroundColor: "#355F8F",
    borderColor: "rgba(174,210,246,0.18)",
  },

  destructiveButton: {
    backgroundColor: "#963F4C",
    borderColor: "rgba(239,145,157,0.20)",
  },

  alertButtonText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
  },

  cancelButtonText: {
    color: "rgba(225,234,244,0.78)",
  },
});

export default AppAlert;
