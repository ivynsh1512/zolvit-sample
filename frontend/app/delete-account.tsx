import React, { useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, Trash2 } from "lucide-react-native";
import { api } from "../src/api";
import { useAuth } from "../src/auth";
import { toErrorMessage } from "../src/errors";
import { colors, radius, spacing } from "../src/theme";

export default function DeleteAccountScreen() {
  const router = useRouter();
  const { logout } = useAuth();
  const [loading, setLoading] = useState(false);

  const confirmDelete = () => {
    Alert.alert(
      "Delete account?",
      "This signs you out and removes your profile, push token, notifications, and wallet/referral records. Legal invoices and paid order records may be retained where required by law.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setLoading(true);
            try {
              await api.deleteAccount();
              await logout();
              router.replace("/(auth)/login");
            } catch (error: unknown) {
              Alert.alert("Could not delete account", toErrorMessage(error));
            } finally {
              setLoading(false);
            }
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="delete-account-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Delete Account</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={styles.container}>
        <View style={styles.card}>
          <Trash2 color={colors.error} size={24} />
          <Text style={styles.title}>Account deletion request</Text>
          <Text style={styles.text}>Deleting your account removes active app access and personal profile data. Some paid order, invoice, tax, fraud-prevention, and legal records can be retained only where required.</Text>
        </View>
        <TouchableOpacity testID="confirm-delete-account" style={[styles.deleteBtn, loading && { opacity: 0.6 }]} onPress={confirmDelete} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.deleteText}>Delete my account</Text>}
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderBottomWidth: 1, borderColor: colors.border,
  },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  container: { padding: spacing.lg },
  card: { padding: spacing.md, backgroundColor: colors.errorSoft, borderRadius: radius.lg, marginBottom: spacing.lg },
  title: { fontSize: 18, fontWeight: "800", color: colors.text, marginTop: spacing.sm },
  text: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginTop: spacing.sm },
  deleteBtn: { height: 54, borderRadius: radius.md, backgroundColor: colors.error, alignItems: "center", justifyContent: "center" },
  deleteText: { color: "#fff", fontSize: 15, fontWeight: "800" },
});
