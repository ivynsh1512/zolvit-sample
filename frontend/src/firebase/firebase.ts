import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, initializeAuth, type Auth } from "firebase/auth";
import { Platform } from "react-native";
import { firebaseConfig } from "./firebaseConfig";

const appInstance: FirebaseApp =
  getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

let authInstance: Auth;
if (Platform.OS === "web") {
  // getAuth() on web automatically configures browserLocalPersistence and browserPopupRedirectResolver
  authInstance = getAuth(appInstance);
} else {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const authModule = require("firebase/auth") as {
      getReactNativePersistence?: (storage: typeof AsyncStorage) => unknown;
    };
    const persistence = authModule.getReactNativePersistence
      ? authModule.getReactNativePersistence(AsyncStorage)
      : undefined;
    authInstance = persistence
      ? initializeAuth(appInstance, { persistence: persistence as never })
      : getAuth(appInstance);
  } catch {
    authInstance = getAuth(appInstance);
  }
}

export const firebaseApp = appInstance;
export const firebaseAuth = authInstance;

export async function initWebAnalyticsIfSupported(): Promise<void> {
  if (Platform.OS !== "web" || typeof window === "undefined") return;
  try {
    const { getAnalytics, isSupported } = await import("firebase/analytics");
    if (await isSupported()) {
      getAnalytics(firebaseApp);
    }
  } catch {
    // Analytics is optional and must never block authentication
  }
}
