import React, { useEffect, useState, useCallback, useRef } from "react";
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView,
  ActivityIndicator, Alert, KeyboardAvoidingView, Platform,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams, useFocusEffect } from "expo-router";
import { ArrowLeft, Send } from "lucide-react-native";
import { api } from "../../src/api";
import { useAuth } from "../../src/auth";
import { colors, spacing, radius } from "../../src/theme";
import { safeBack } from "../../src/nav";

export default function ChatScreen() {
  const router = useRouter();
  const { orderId } = useLocalSearchParams<{ orderId: string }>();
  const { user } = useAuth();
  const [messages, setMessages] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  const load = async () => {
    try {
      const res: any = await api.chatList(String(orderId));
      setMessages(res);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 100);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally { setLoading(false); }
  };

  useFocusEffect(useCallback(() => { load(); }, [orderId]));

  // Poll every 5s
  useEffect(() => {
    const t = setInterval(() => { api.chatList(String(orderId)).then(setMessages as any).catch(() => {}); }, 5000);
    return () => clearInterval(t);
  }, [orderId]);

  const send = async () => {
    if (!text.trim()) return;
    setSending(true);
    try {
      const m: any = await api.chatSend(String(orderId), text.trim());
      setMessages((prev) => [...prev, m]);
      setText("");
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
    } catch (e: any) {
      Alert.alert("Error", e.message);
    } finally { setSending(false); }
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="chat-screen">
      <View style={styles.topBar}>
        <TouchableOpacity testID="back-button" onPress={() => safeBack(router, "/(tabs)/orders")} style={styles.iconBtn}>
          <ArrowLeft color={colors.text} size={20} />
        </TouchableOpacity>
        <View>
          <Text style={styles.topTitle}>Order #{String(orderId).slice(0, 8).toUpperCase()}</Text>
          <Text style={styles.topSub}>Chat with your expert</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
        {loading ? (
          <View style={styles.center}><ActivityIndicator color={colors.accent} /></View>
        ) : (
          <ScrollView ref={scrollRef} contentContainerStyle={{ padding: spacing.md, gap: spacing.sm }}>
            {messages.length === 0 ? (
              <View style={styles.empty}>
                <Text style={styles.emptyText}>No messages yet. Say hi to your expert!</Text>
              </View>
            ) : null}
            {messages.map((m) => {
              const mine = m.sender_id === user?.id;
              return (
                <View key={m.id} style={[styles.row, mine ? styles.rowMine : styles.rowThem]}>
                  <View style={[styles.bubble, mine ? styles.bMine : styles.bThem]}>
                    {!mine ? <Text style={styles.sender}>{m.sender_name} {m.sender_role === "admin" ? "(Expert)" : ""}</Text> : null}
                    <Text style={mine ? styles.textMine : styles.textThem}>{m.text}</Text>
                    <Text style={[styles.time, mine ? styles.timeMine : styles.timeThem]}>
                      {new Date(m.created_at).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        )}

        <View style={styles.composer}>
          <TextInput
            testID="chat-input"
            style={styles.composerInput}
            value={text}
            onChangeText={setText}
            placeholder="Type a message…"
            placeholderTextColor={colors.textTertiary}
            multiline
            maxLength={500}
          />
          <TouchableOpacity
            testID="chat-send"
            style={[styles.sendBtn, !text.trim() && { opacity: 0.5 }]}
            disabled={!text.trim() || sending}
            onPress={send}
          >
            <Send color="#fff" size={18} />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: { flexDirection: "row", alignItems: "center", padding: spacing.md, gap: spacing.sm, borderBottomWidth: 1, borderColor: colors.border },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 14, fontWeight: "800", color: colors.text },
  topSub: { fontSize: 11, color: colors.accent, fontWeight: "600", marginTop: 2 },
  empty: { padding: spacing.xl, alignItems: "center" },
  emptyText: { color: colors.textSecondary, fontSize: 13 },
  row: { flexDirection: "row" },
  rowMine: { justifyContent: "flex-end" },
  rowThem: { justifyContent: "flex-start" },
  bubble: { maxWidth: "80%", padding: 10, borderRadius: radius.lg },
  bMine: { backgroundColor: colors.primary, borderBottomRightRadius: 4 },
  bThem: { backgroundColor: colors.bgMuted, borderBottomLeftRadius: 4 },
  sender: { fontSize: 10, color: colors.accent, fontWeight: "800", marginBottom: 2 },
  textMine: { color: "#fff", fontSize: 14 },
  textThem: { color: colors.text, fontSize: 14 },
  time: { fontSize: 9, marginTop: 4, alignSelf: "flex-end" },
  timeMine: { color: "#A1A1AA" },
  timeThem: { color: colors.textTertiary },
  composer: { flexDirection: "row", alignItems: "flex-end", padding: spacing.sm, gap: 6, borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.bg },
  composerInput: { flex: 1, minHeight: 44, maxHeight: 120, paddingHorizontal: spacing.md, paddingVertical: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg, fontSize: 14, color: colors.text },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center" },
});
