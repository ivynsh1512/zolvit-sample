import React from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "../src/auth";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="dark" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: "#FFFFFF" } }}>
          <Stack.Screen name="index" />
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="service/[slug]" options={{ presentation: "card" }} />
          <Stack.Screen name="order/[id]" options={{ presentation: "card" }} />
          <Stack.Screen name="checkout/[orderId]" options={{ presentation: "modal" }} />
          <Stack.Screen name="upload/[orderId]" options={{ presentation: "card" }} />
          <Stack.Screen name="refer" options={{ presentation: "card" }} />
          <Stack.Screen name="notifications" options={{ presentation: "card" }} />
          <Stack.Screen name="consult" options={{ presentation: "modal" }} />
          <Stack.Screen name="support" options={{ presentation: "card" }} />
          <Stack.Screen name="delete-account" options={{ presentation: "card" }} />
          <Stack.Screen name="legal/privacy" options={{ presentation: "card" }} />
          <Stack.Screen name="legal/terms" options={{ presentation: "card" }} />
          <Stack.Screen name="chat/[orderId]" options={{ presentation: "card" }} />
          <Stack.Screen name="invoice/[orderId]" options={{ presentation: "card" }} />
          <Stack.Screen name="blog" options={{ presentation: "card" }} />
          <Stack.Screen name="admin/index" />
          <Stack.Screen name="admin/services" options={{ presentation: "card" }} />
          <Stack.Screen name="admin/experts" options={{ presentation: "card" }} />
          <Stack.Screen name="admin/leads" options={{ presentation: "card" }} />
          <Stack.Screen name="admin/analytics" options={{ presentation: "card" }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
