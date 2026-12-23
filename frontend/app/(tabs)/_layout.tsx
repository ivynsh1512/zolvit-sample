import React from "react";
import { Tabs } from "expo-router";
import { Home, Briefcase, Package, User } from "lucide-react-native";
import { colors, shadow } from "../../src/theme";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textTertiary,
        tabBarStyle: {
          backgroundColor: colors.bg,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: 64,
          paddingBottom: 8,
          paddingTop: 8,
          ...shadow.sm,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700", letterSpacing: 0.2 },
      }}
    >
      <Tabs.Screen name="home" options={{
        title: "Home",
        tabBarIcon: ({ color }) => <Home color={color} size={22} strokeWidth={2.1} />,
        tabBarButtonTestID: "tab-home",
      }} />
      <Tabs.Screen name="services" options={{
        title: "Services",
        tabBarIcon: ({ color }) => <Briefcase color={color} size={22} strokeWidth={2.1} />,
        tabBarButtonTestID: "tab-services",
      }} />
      <Tabs.Screen name="orders" options={{
        title: "Orders",
        tabBarIcon: ({ color }) => <Package color={color} size={22} strokeWidth={2.1} />,
        tabBarButtonTestID: "tab-orders",
      }} />
      <Tabs.Screen name="profile" options={{
        title: "Profile",
        tabBarIcon: ({ color }) => <User color={color} size={22} strokeWidth={2.1} />,
        tabBarButtonTestID: "tab-profile",
      }} />
    </Tabs>
  );
}
