import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter, useLocalSearchParams } from "expo-router";
import { ArrowLeft, BookOpen, Clock } from "lucide-react-native";
import { api } from "../src/api";
import { colors, spacing, radius } from "../src/theme";

export default function BlogScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [list, setList] = useState<any[]>([]);
  const [article, setArticle] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (id) {
      api.article(String(id)).then(setArticle as any).finally(() => setLoading(false));
    } else {
      api.knowledge().then(setList as any).finally(() => setLoading(false));
    }
  }, [id]);

  if (loading) {
    return <SafeAreaView style={styles.safe}><View style={styles.center}><ActivityIndicator color={colors.accent} /></View></SafeAreaView>;
  }

  if (article) {
    return (
      <SafeAreaView style={styles.safe} edges={["top"]} testID="blog-article">
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><ArrowLeft color={colors.text} size={20} /></TouchableOpacity>
          <Text style={styles.topTitle} numberOfLines={1}>Knowledge Hub</Text>
          <View style={{ width: 40 }} />
        </View>
        <ScrollView contentContainerStyle={{ padding: spacing.lg }}>
          <Text style={styles.cat}>{article.category.toUpperCase()}</Text>
          <Text style={styles.h1}>{article.title}</Text>
          <View style={styles.meta}><Clock size={12} color={colors.textSecondary} /><Text style={styles.metaText}>{article.read_min} min read</Text></View>
          <Text style={styles.body}>{article.body}</Text>
          <TouchableOpacity testID="article-consult" style={styles.cta} onPress={() => router.push("/consult")}>
            <Text style={styles.ctaText}>Talk to a free expert →</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top"]} testID="blog-screen">
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}><ArrowLeft color={colors.text} size={20} /></TouchableOpacity>
        <Text style={styles.topTitle}>Knowledge Hub</Text>
        <View style={{ width: 40 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md }}>
        <View style={styles.intro}>
          <View style={styles.introIcon}><BookOpen color={colors.accent} size={20} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.introTitle}>Learn from experts</Text>
            <Text style={styles.introDesc}>Quick reads on tax, GST, company law & IP — free guides updated by our CAs.</Text>
          </View>
        </View>
        {list.map((a) => (
          <TouchableOpacity key={a.id} testID={`blog-${a.id}`} style={styles.card} onPress={() => router.push({ pathname: "/blog", params: { id: a.id } })}>
            <Text style={styles.cardCat}>{a.category}</Text>
            <Text style={styles.cardTitle}>{a.title}</Text>
            <Text style={styles.cardSummary} numberOfLines={2}>{a.summary}</Text>
            <View style={styles.cardFoot}>
              <Clock size={11} color={colors.textTertiary} />
              <Text style={styles.cardMin}>{a.read_min} min read</Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center" },
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: spacing.md, borderBottomWidth: 1, borderColor: colors.border },
  iconBtn: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  topTitle: { fontSize: 16, fontWeight: "800", color: colors.text },
  intro: { flexDirection: "row", gap: spacing.sm, padding: spacing.md, backgroundColor: colors.bgMuted, borderRadius: radius.lg },
  introIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.accentSoft, alignItems: "center", justifyContent: "center" },
  introTitle: { fontSize: 15, fontWeight: "800", color: colors.text },
  introDesc: { fontSize: 12, color: colors.textSecondary, marginTop: 2, lineHeight: 17 },
  card: { padding: spacing.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: radius.lg },
  cardCat: { fontSize: 10, fontWeight: "800", color: colors.accent, letterSpacing: 0.5 },
  cardTitle: { fontSize: 16, fontWeight: "800", color: colors.text, marginTop: 4, letterSpacing: -0.3 },
  cardSummary: { fontSize: 13, color: colors.textSecondary, marginTop: 4, lineHeight: 18 },
  cardFoot: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: spacing.sm },
  cardMin: { fontSize: 11, color: colors.textTertiary, fontWeight: "600" },
  cat: { fontSize: 11, fontWeight: "800", color: colors.accent, letterSpacing: 0.5 },
  h1: { fontSize: 24, fontWeight: "800", color: colors.text, letterSpacing: -0.5, marginTop: 6 },
  meta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 6 },
  metaText: { fontSize: 12, color: colors.textSecondary, fontWeight: "600" },
  body: { fontSize: 15, color: colors.text, lineHeight: 24, marginTop: spacing.lg },
  cta: { padding: spacing.md, backgroundColor: colors.accentSoft, borderRadius: radius.md, marginTop: spacing.lg, alignItems: "center" },
  ctaText: { fontSize: 14, fontWeight: "800", color: colors.accentDark },
});
