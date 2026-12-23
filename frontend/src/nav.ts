import { Router } from "expo-router";

/**
 * Safely navigates back if there is a navigation stack; otherwise replaces
 * with the provided fallback route (prevents dead back buttons on web reload/direct URL).
 */
export function safeBack(router: Router, fallback: string = "/(tabs)/home") {
  if (typeof router.canGoBack === "function" && router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback as never);
  }
}
