import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import { ShieldCheck, Mail, Lock } from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius } from "../../src/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { login, sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetMode, setResetMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const onEmailLogin = async () => {
    setError("");
    setInfo("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) return setError("Email and password are required");
    if (loading) return;
    setLoading(true);
    try {
      const u = await login(normalizedEmail, password);
      const isAdmin = u.role === "admin" || u.role === "super_admin";
      router.replace(isAdmin ? "/admin" : "/(tabs)/home");
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Sign in failed"));
    } finally {
      setLoading(false);
    }
  };

  const onPasswordReset = async () => {
    setError("");
    setInfo("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !/^\S+@\S+\.\S+$/.test(normalizedEmail)) {
      return setError("Enter a valid email address");
    }
    if (loading) return;
    setLoading(true);
    try {
      await sendPasswordReset(normalizedEmail);
      setInfo("If an account exists for this email, a password reset link has been sent.");
      setResetMode(false);
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Could not send password reset email"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} testID="login-screen">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <View style={styles.brandBlock}>
            <View style={styles.logoBox}><ShieldCheck color={colors.accent} size={28} strokeWidth={2.5} /></View>
            <Text style={styles.brand}>Zolvit</Text>
            <Text style={styles.tagline}>Wadhwani Associates · Tax & Legal Platform</Text>
          </View>

          <Text style={styles.title}>{resetMode ? "Reset password" : "Welcome back"}</Text>
          <Text style={styles.subtitle}>
            {resetMode ? "Enter your email to receive a reset link" : "Sign in with your email and password"}
          </Text>

          <View style={styles.inputWrap}>
            <Mail color={colors.textSecondary} size={18} />
            <TextInput
              testID="login-email-input"
              placeholder="Email address"
              placeholderTextColor={colors.textTertiary}
              style={styles.input}
              autoCapitalize="none"
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
            />
          </View>

          {!resetMode ? (
            <View style={styles.inputWrap}>
              <Lock color={colors.textSecondary} size={18} />
              <TextInput
                testID="login-password-input"
                placeholder="Password"
                placeholderTextColor={colors.textTertiary}
                style={styles.input}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />
            </View>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}
          {info ? <Text style={styles.info}>{info}</Text> : null}

          <TouchableOpacity
            testID="login-submit-button"
            style={[styles.btn, loading && { opacity: 0.6 }]}
            onPress={resetMode ? onPasswordReset : onEmailLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.btnText}>{resetMode ? "Send Reset Link" : "Sign In"}</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            testID="toggle-password-reset"
            onPress={() => {
              setError("");
              setInfo("");
              setResetMode((v) => !v);
            }}
            style={{ alignSelf: "center", marginTop: spacing.md }}
          >
            <Text style={styles.linkText}>
              {resetMode ? "Back to sign in" : "Forgot password?"}
            </Text>
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={styles.footerText}>New here? </Text>
            <Link href="/(auth)/signup" asChild>
              <TouchableOpacity testID="go-to-signup">
                <Text style={styles.linkText}>Create an account</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.lg, paddingTop: spacing.xl },
  brandBlock: { alignItems: "flex-start", marginBottom: spacing.xl },
  logoBox: { width: 56, height: 56, borderRadius: radius.lg, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center", marginBottom: spacing.md },
  brand: { fontSize: 28, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  tagline: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },
  title: { fontSize: 32, fontWeight: "800", color: colors.text, letterSpacing: -0.8 },
  subtitle: { fontSize: 15, color: colors.textSecondary, marginTop: 6, marginBottom: spacing.lg },
  inputWrap: { flexDirection: "row", alignItems: "center", borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: spacing.md, marginBottom: spacing.md, gap: spacing.sm, height: 56 },
  input: { flex: 1, fontSize: 15, color: colors.text, height: "100%" },
  btn: { height: 56, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center", justifyContent: "center", marginTop: spacing.sm },
  btnText: { color: colors.primaryFg, fontSize: 16, fontWeight: "700" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  footerText: { color: colors.textSecondary, fontSize: 14 },
  linkText: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  error: { color: colors.error, backgroundColor: colors.errorSoft, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md, fontSize: 13 },
  info: { color: colors.success, backgroundColor: colors.successSoft, padding: spacing.md, borderRadius: radius.md, marginBottom: spacing.md, fontSize: 13 },
});
