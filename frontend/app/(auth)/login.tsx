import React, { useState } from "react";
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Link, useRouter } from "expo-router";
import { ShieldCheck, Mail, Lock, ArrowRight } from "lucide-react-native";
import { useAuth } from "../../src/auth";
import { toErrorMessage } from "../../src/errors";
import { colors, spacing, radius } from "../../src/theme";

export default function LoginScreen() {
  const router = useRouter();
  const { login, loginWithGoogle, sendPasswordReset } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [resetMode, setResetMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const routeAfterAuth = (role: string) => {
    const isAdmin = role === "admin" || role === "super_admin";
    router.replace(isAdmin ? "/admin" : "/(tabs)/home");
  };

  const onEmailLogin = async () => {
    setError("");
    setInfo("");
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) return setError("Email and password are required");
    if (loading || googleLoading) return;
    setLoading(true);
    try {
      const u = await login(normalizedEmail, password);
      routeAfterAuth(u.role);
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Sign in failed"));
    } finally {
      setLoading(false);
    }
  };

  const onGoogleSignIn = async () => {
    setError("");
    setInfo("");
    if (loading || googleLoading) return;
    setGoogleLoading(true);
    try {
      const u = await loginWithGoogle();
      routeAfterAuth(u.role);
    } catch (e: unknown) {
      setError(toErrorMessage(e, "Google sign-in failed"));
    } finally {
      setGoogleLoading(false);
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
      setInfo("Password reset link sent. Check your inbox (and spam folder).");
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
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <View style={styles.brandBlock}>
              <View style={styles.logoBox}>
                <ShieldCheck color={colors.accent} size={28} strokeWidth={2.5} />
              </View>
              <Text style={styles.brand}>Zolvit</Text>
              <Text style={styles.tagline}>Smart Tax, GST & Legal Compliance Platform</Text>
            </View>

            <Text style={styles.title}>{resetMode ? "Reset password" : "Welcome back"}</Text>
            <Text style={styles.subtitle}>
              {resetMode
                ? "Enter your email to receive a Firebase password reset link"
                : "Sign in to manage your filings, documents & orders"}
            </Text>

            {!resetMode ? (
              <>
                <TouchableOpacity
                  testID="google-signin-button"
                  style={[styles.googleBtn, (loading || googleLoading) && { opacity: 0.6 }]}
                  onPress={onGoogleSignIn}
                  disabled={loading || googleLoading}
                >
                  {googleLoading ? (
                    <ActivityIndicator color={colors.text} />
                  ) : (
                    <>
                      <Text style={styles.googleIcon}>G</Text>
                      <Text style={styles.googleBtnText}>Continue with Google</Text>
                    </>
                  )}
                </TouchableOpacity>

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={styles.dividerText}>OR</Text>
                  <View style={styles.dividerLine} />
                </View>
              </>
            ) : null}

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
              style={[styles.btn, (loading || googleLoading) && { opacity: 0.6 }]}
              onPress={resetMode ? onPasswordReset : onEmailLogin}
              disabled={loading || googleLoading}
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
              <Text style={styles.footerText}>New to Zolvit? </Text>
              <Link href="/(auth)/signup" asChild>
                <TouchableOpacity testID="go-to-signup">
                  <Text style={styles.linkText}>Create an account</Text>
                </TouchableOpacity>
              </Link>
            </View>

            <TouchableOpacity
              testID="browse-services-public"
              style={styles.browseBtn}
              onPress={() => router.push("/(tabs)/services")}
            >
              <Text style={styles.browseBtnText}>Browse services without signing in</Text>
              <ArrowRight size={15} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bgMuted },
  scroll: { flexGrow: 1, justifyContent: "center", padding: spacing.md },
  card: {
    width: "100%",
    maxWidth: 440,
    alignSelf: "center",
    backgroundColor: colors.bg,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  brandBlock: { alignItems: "flex-start", marginBottom: spacing.lg },
  logoBox: {
    width: 52,
    height: 52,
    borderRadius: radius.lg,
    backgroundColor: colors.accentSoft,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.sm,
  },
  brand: { fontSize: 26, fontWeight: "800", color: colors.text, letterSpacing: -0.5 },
  tagline: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
  title: { fontSize: 26, fontWeight: "800", color: colors.text, letterSpacing: -0.6 },
  subtitle: { fontSize: 14, color: colors.textSecondary, marginTop: 4, marginBottom: spacing.lg, lineHeight: 20 },
  googleBtn: {
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.bg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
  },
  googleIcon: { fontSize: 18, fontWeight: "800", color: "#4285F4" },
  googleBtnText: { fontSize: 15, fontWeight: "700", color: colors.text },
  dividerRow: { flexDirection: "row", alignItems: "center", marginVertical: spacing.md, gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.border },
  dividerText: { fontSize: 11, fontWeight: "700", color: colors.textTertiary, letterSpacing: 0.8 },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
    height: 52,
  },
  input: { flex: 1, fontSize: 15, color: colors.text, height: "100%" },
  btn: {
    height: 52,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
  },
  btnText: { color: colors.primaryFg, fontSize: 15, fontWeight: "700" },
  footer: { flexDirection: "row", justifyContent: "center", marginTop: spacing.lg },
  footerText: { color: colors.textSecondary, fontSize: 14 },
  linkText: { color: colors.accent, fontSize: 14, fontWeight: "700" },
  error: {
    color: colors.error,
    backgroundColor: colors.errorSoft,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    fontSize: 13,
  },
  info: {
    color: colors.success,
    backgroundColor: colors.successSoft,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.md,
    fontSize: 13,
  },
  browseBtn: {
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderColor: colors.border,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  browseBtnText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
});
