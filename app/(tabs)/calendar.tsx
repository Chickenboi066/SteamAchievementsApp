import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import HuntingHeatmap, { type CalendarCompletion } from '@/components/calendar/HuntingHeatmap';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';

const COLORS = {
  background: '#101923',
  text: '#E5F1FA',
  muted: '#91A8BA',
  green: '#66C0F4',
};

export default function CalendarScreen() {
  const [completions, setCompletions] = useState<CalendarCompletion[]>([]);
  const [loading, setLoading] = useState(true);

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
        <Text style={styles.heading}>Calendar</Text>
        <Text style={styles.description}>
          Suivez votre progression et vos jeux terminés à 100 %.
        </Text>
      </View>
      {loading ? (
        <View style={styles.loading}><ActivityIndicator color={COLORS.green} /><Text style={styles.description}>Chargement des complétions Steam…</Text></View>
      ) : (
        <HuntingHeatmap completions={completions} />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: COLORS.background, flex: 1 },
  content: { alignSelf: 'center', gap: 24, maxWidth: 1000, paddingHorizontal: 20, paddingBottom: 40, paddingTop: 28, width: '100%' },
  header: { gap: 6 },
  kicker: { color: '#66C0F4', fontSize: 10, fontWeight: '700', letterSpacing: 1.6 },
  heading: { color: COLORS.text, fontSize: 30, fontWeight: '800' },
  description: { color: COLORS.muted, fontSize: 13, lineHeight: 20 },
  loading: { padding: 30, alignItems: 'center', gap: 10 },
});
