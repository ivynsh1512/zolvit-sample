import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import Constants from "expo-constants";
import { api } from "./api";
import { logger } from "./logger";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  try {
    if (!Device.isDevice) {
      return null;
    }
    if (Platform.OS === "android") {
      await Notifications.setNotificationChannelAsync("default", {
        name: "default",
        importance: Notifications.AndroidImportance.HIGH,
        lightColor: "#10B981",
      });
    }
    const { status: existing } = await Notifications.getPermissionsAsync();
    let final = existing;
    if (existing !== "granted") {
      const { status } = await Notifications.requestPermissionsAsync();
      final = status;
    }
    if (final !== "granted") {
      return null;
    }
    const expoConfig = Constants.expoConfig as { extra?: { eas?: { projectId?: string } } } | null;
    const easConfig = Constants.easConfig as { projectId?: string } | null;
    const projectId =
      expoConfig?.extra?.eas?.projectId ||
      easConfig?.projectId;
    const tokenRes = projectId
      ? await Notifications.getExpoPushTokenAsync({ projectId })
      : await Notifications.getExpoPushTokenAsync();
    const token = tokenRes.data;
    try {
      await api.savePushToken(token);
    } catch (e) {
      logger.warn("[push] save failed", e);
    }
    return token;
  } catch (e) {
    logger.warn("[push] registration failed", e);
    return null;
  }
}
