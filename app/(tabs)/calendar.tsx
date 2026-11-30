import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import HuntingHeatmap, { type CalendarCompletion } from '@/components/calendar/HuntingHeatmap';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';

const COLORS = {
  background: '#101923',
  text: '#E5F1FA',
  muted: '#91A8BA',
  accent: '#66C0F4',
  surface: '#182635',
  border: '#2B4358',
};

export default function CalendarScreen() {
  const [completions, setCompletions] = useState<CalendarCompletion[]>([]);
  const [loading, setLoading] = useState(true);
  const completionCount = useMemo(() => completions.reduce((total, item) => total + item.games.length, 0), [completions]);
  const yearCount = useMemo(() => completions.filter((item) => item.date.startsWith(String(new Date().getFullYear()))).reduce((total, item) => total + item.games.length, 0), [completions]);

  useEffect(() => {
    let active = true;
    getSteamLibrary().then((library) => {
      if (!active) return;
      const grouped = new Map<string, Array<{ name: string; appId: number }>>();
      (library?.completedGames ?? []).forEach((game) => {
        const names = grouped.get(game.completionDate) ?? [];
        names.push({ name: game.name, appId: game.appId });
        grouped.set(game.completionDate, names);
      });
      setCompletions(Array.from(grouped, ([date, games]) => ({ date, games })));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      <View style={styles.header}>
        <Text style={styles.kicker}>STEAM ACHIEVEMENTS</Text>
        <Text style={styles.heading}>Calendrier</Text>
        <Text style={styles.description}>
          Historique de tes jeux terminés à 100 %, jour après jour.
        </Text>
      </View>
      {!loading && <View style={styles.summary}>
        <View style={styles.summaryItem}><Text style={styles.summaryValue}>{completionCount}</Text><Text style={styles.summaryLabel}>JEUX TERMINÉS</Text></View>
        <View style={styles.summaryDivider} />
        <View style={styles.summaryItem}><Text style={styles.summaryValue}>{yearCount}</Text><Text style={styles.summaryLabel}>CETTE ANNÉE</Text></View>
      </View>}
      {loading ? (
        <View style={styles.loading}><ActivityIndicator color={COLORS.accent} /><Text style={styles.description}>Chargement des complétions Steam…</Text></View>
      ) : (
        <HuntingHeatmap completions={completions} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: COLORS.background, flex: 1 },
  content: { alignSelf: 'center', gap: 28, maxWidth: 1180, paddingHorizontal: 24, paddingBottom: 48, paddingTop: 32, width: '100%' },
  header: { gap: 6 },
  kicker: { color: COLORS.accent, fontSize: 10, fontWeight: '700', letterSpacing: 1.4 },
  heading: { color: COLORS.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.8 },
  description: { color: COLORS.muted, fontSize: 13, lineHeight: 20 },
  summary: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', backgroundColor: COLORS.surface, borderWidth: 1, borderColor: COLORS.border, borderRadius: 6, paddingVertical: 16, paddingHorizontal: 22, gap: 24 },
  summaryItem: { gap: 4 },
  summaryValue: { color: COLORS.text, fontSize: 24, fontWeight: '700' },
  summaryLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  summaryDivider: { width: 1, height: 36, backgroundColor: COLORS.border },
  loading: { padding: 30, alignItems: 'center', gap: 10 },
});
