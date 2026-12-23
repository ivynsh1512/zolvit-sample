import React from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, Mail, Phone, ShieldCheck } from "lucide-react-native";
import { legalContent } from "../src/legal";
import { colors, radius, spacing } from "../src/theme";

export default function SupportScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="support-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Help & Support</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={styles.container}>
        <View style={styles.card}>
          <ShieldCheck color={colors.accent} size={24} />
          <Text style={styles.title}>Wadhwani LegalPro Support</Text>
          <Text style={styles.text}>For order help, payments, document handling, refunds, privacy, or account deletion support, contact us from your registered email or phone.</Text>
        </View>
        <TouchableOpacity testID="email-support" style={styles.row} onPress={() => Linking.openURL(`mailto:${legalContent.supportEmail}`)}>
          <Mail color={colors.text} size={18} />
          <Text style={styles.rowText}>{legalContent.supportEmail}</Text>
        </TouchableOpacity>
        <TouchableOpacity testID="call-support" style={styles.row} onPress={() => Linking.openURL("tel:+910000000000")}>
          <Phone color={colors.text} size={18} />
          <Text style={styles.rowText}>+91 00000 00000</Text>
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
  card: { padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.lg, marginBottom: spacing.md },
  title: { fontSize: 18, fontWeight: "800", color: colors.text, marginTop: spacing.sm },
  text: { fontSize: 13, color: colors.textSecondary, lineHeight: 20, marginTop: spacing.sm },
  row: {
    flexDirection: "row", alignItems: "center", gap: spacing.md,
    padding: spacing.md, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  rowText: { fontSize: 14, color: colors.text, fontWeight: "700" },
});
