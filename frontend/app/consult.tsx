import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert, Modal, Pressable, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { ArrowLeft, MessageSquare, Phone, X, CheckCircle2 } from "lucide-react-native";
import { api } from "../src/api";
import { colors, spacing, radius } from "../src/theme";

export default function ConsultScreen() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [serviceInterest, setServiceInterest] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    if (!name || !phone) return Alert.alert("Required", "Name and phone number are required.");
    setLoading(true);
    try {
      await api.createConsultation({
        name: name.trim(), phone: phone.trim(), email: email.trim(),
        service_interest: serviceInterest, message,
      });
      setDone(true);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally { setLoading(false); }
  };

  if (done) {
    return (
      <SafeAreaView style={styles.safe} testID="consult-success">
        <View style={styles.successWrap}>
          <View style={styles.successIcon}>
            <CheckCircle2 color={colors.accent} size={56} strokeWidth={2} />
          </View>
          <Text style={styles.h1}>We&apos;ll call you back!</Text>
          <Text style={styles.successDesc}>
            Our expert will call you on{"\n"}
            <Text style={{ fontWeight: "800", color: colors.text }}>+91 {phone}</Text>
            {"\n"}within 30 minutes.
          </Text>
          <TouchableOpacity testID="consult-done" style={styles.primaryBtn} onPress={() => router.back()}>
            <Text style={styles.primaryBtnText}>Done</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="consult-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => router.back()} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <Text style={styles.topTitle}>Free Consultation</Text>
        <View style={{ width: 40 }} />
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
          <View style={styles.heroBlock}>
            <View style={styles.heroIcon}><MessageSquare color={colors.accent} size={24} /></View>
            <Text style={styles.heroTitle}>Talk to a CA / Lawyer for FREE</Text>
            <Text style={styles.heroSub}>30-min consultation · No obligation · 4.8★ experts</Text>
          </View>

          <Text style={styles.label}>Your name *</Text>
          <TextInput testID="consult-name" style={styles.input} value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={colors.textTertiary} />

          <Text style={styles.label}>Mobile number *</Text>
          <TextInput testID="consult-phone" style={styles.input} value={phone} onChangeText={setPhone}
            placeholder="10-digit mobile" placeholderTextColor={colors.textTertiary} keyboardType="phone-pad" maxLength={10} />

          <Text style={styles.label}>Email (optional)</Text>
          <TextInput testID="consult-email" style={styles.input} value={email} onChangeText={setEmail}
            placeholder="you@example.com" placeholderTextColor={colors.textTertiary} keyboardType="email-address" autoCapitalize="none" />

          <Text style={styles.label}>What do you need help with?</Text>
          <TextInput testID="consult-service" style={styles.input} value={serviceInterest} onChangeText={setServiceInterest}
            placeholder="e.g. ITR filing, GST registration" placeholderTextColor={colors.textTertiary} />

          <Text style={styles.label}>Message (optional)</Text>
          <TextInput testID="consult-msg" style={[styles.input, styles.textarea]} value={message} onChangeText={setMessage}
            placeholder="Tell us more…" placeholderTextColor={colors.textTertiary} multiline />

          <TouchableOpacity testID="consult-submit" style={[styles.btn, loading && { opacity: 0.6 }]} onPress={submit} disabled={loading}>
            {loading ? <ActivityIndicator color="#fff" /> : (
              <><Phone color="#fff" size={16} /><Text style={styles.btnText}>Request Callback</Text></>
            )}
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, borderBottomWidth: 1, borderColor: colors.border },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  heroBlock: { backgroundColor: colors.bgMuted, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg, alignItems: "flex-start" },
  heroIcon: { width: 48, height: 48, borderRadius: radius.lg, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: spacing.sm },
  heroTitle: { fontSize: 20, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  heroSub: { fontSize: 13, color: colors.textSecondary, marginTop: 4 },
  label: { fontSize: 12, fontWeight: "700", color: colors.textSecondary, marginBottom: 6, marginTop: spacing.sm, letterSpacing: 0.4 },
  input: { borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, padding: 14, fontSize: 14, color: colors.text },
  textarea: { minHeight: 80, textAlignVertical: "top" },
  btn: { flexDirection: "row", gap: 8, height: 54, borderRadius: radius.md, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", marginTop: spacing.lg },
  btnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
  successWrap: { flex: 1, padding: spacing.xl, alignItems: "center", justifyContent: "center" },
  successIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: spacing.lg },
  h1: { fontSize: 24, fontWeight: "800", color: colors.text, textAlign: "center" },
  successDesc: { fontSize: 14, color: colors.textSecondary, textAlign: "center", marginTop: spacing.sm, lineHeight: 22 },
  primaryBtn: { width: "100%", height: 54, backgroundColor: colors.primary, borderRadius: radius.md, alignItems: "center", justifyContent: "center", marginTop: spacing.lg },
  primaryBtnText: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
