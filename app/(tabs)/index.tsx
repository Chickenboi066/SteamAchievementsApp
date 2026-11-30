import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import HuntingHeatmap, { type CalendarCompletion } from '@/components/calendar/HuntingHeatmap';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';
import { getAllCustomGameData, type CustomGameData } from '@/services/storage/customGameData';
import type { SyncedSteamGame } from '@/services/steam/steamService';

const COLORS = { bg: '#0D1410', card: '#16221B', border: '#23352A', green: '#3FB950', text: '#E6F0E8', muted: '#91A397', amber: '#FBBF24' };

export default function DashboardScreen() {
  const router = useRouter();
  const [games, setGames] = useState<SyncedSteamGame[]>([]);
  const [custom, setCustom] = useState<Record<string, CustomGameData>>({});
  const [completions, setCompletions] = useState<CalendarCompletion[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([getSteamLibrary(), getAllCustomGameData()]).then(([library, customData]) => {
      if (!active) return;
      const syncedGames = library?.games ?? [];
      setGames(syncedGames);
      setCustom(customData);
      const grouped = new Map<string, string[]>();
      (library?.completedGames ?? []).forEach((game) => {
        const list = grouped.get(game.completionDate) ?? [];
        list.push(game.name);
        grouped.set(game.completionDate, list);
      });
      setCompletions(Array.from(grouped, ([date, names]) => ({ date, games: names })));
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const stats = useMemo(() => {
    const trackable = games.filter((game) => game.totalAchievements > 0);
    const average = trackable.length
      ? Math.round(trackable.reduce((sum, game) => sum + game.unlockedAchievements / game.totalAchievements, 0) / trackable.length * 100)
      : 0;
    return {
      completed: games.filter((game) => game.totalAchievements > 0 && game.unlockedAchievements === game.totalAchievements).length,
      average,
      playing: games.filter((game) => (custom[String(game.appid)]?.status ?? 'backlog') === 'playing').length,
      missable: games.filter((game) => custom[String(game.appid)]?.isMissable).length,
    };
  }, [games, custom]);

  const playingGames = useMemo(() => games
    .filter((game) => (custom[String(game.appid)]?.status ?? 'backlog') === 'playing')
    .slice(0, 4), [games, custom]);

  const recentGames = useMemo(() => [...games]
    .filter((game) => game.playtime_forever && game.playtime_forever > 0)
    .sort((a, b) => (b.playtime_forever ?? 0) - (a.playtime_forever ?? 0))
    .slice(0, 4), [games]);

  if (loading) return <View style={styles.loading}><ActivityIndicator color={COLORS.green} /><Text style={styles.muted}>Chargement du tableau de bord…</Text></View>;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <View>
          <Text style={styles.kicker}>STEAM ACHIEVEMENTS TRACKER</Text>
          <Text style={styles.title}>Dashboard</Text>
          <Text style={styles.subtitle}>Ton parcours de chasse aux succès.</Text>
        </View>
        <Pressable onPress={() => router.push('/profile')} style={styles.profileButton}><Text style={styles.profileButtonText}>Steam ↗</Text></Pressable>
      </View>

      {games.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Bienvenue dans ton espace de chasse</Text>
          <Text style={styles.muted}>Connecte-toi avec Steam ou recherche un profil public pour importer une bibliothèque et commencer à suivre tes succès.</Text>
          <Pressable style={styles.primaryButton} onPress={() => router.push('/profile')}><Text style={styles.primaryButtonText}>Connecter un profil Steam</Text></Pressable>
        </View>
      ) : (
        <>
          <View style={styles.statsGrid}>
            <StatCard label="100 % obtenus" value={String(stats.completed)} detail="Jeux complétés" />
            <StatCard label="Taux moyen" value={`${stats.average}%`} detail="Succès débloqués" />
            <StatCard label="Jeux en cours" value={String(stats.playing)} detail="Statut personnel" />
            <StatCard label="Avec Missables" value={String(stats.missable)} detail="À surveiller" accent />
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>En ce moment</Text><Pressable onPress={() => router.push('/games')}><Text style={styles.link}>Toute la bibliothèque →</Text></Pressable></View>
            {(playingGames.length > 0 ? playingGames : recentGames).length === 0 ? (
              <Text style={styles.muted}>Aucun jeu en cours pour le moment. Choisis un jeu dans ta bibliothèque pour commencer.</Text>
            ) : (playingGames.length > 0 ? playingGames : recentGames).map((game) => {
              const percent = game.totalAchievements > 0 ? Math.round(game.unlockedAchievements / game.totalAchievements * 100) : 0;
              return (
                <Pressable key={game.appid} style={styles.gameRow} onPress={() => router.push({ pathname: '/game/[id]', params: { id: String(game.appid) } })}>
                  <View style={styles.gameArtwork}><Text style={styles.gameArtworkText}>🎮</Text></View>
                  <View style={styles.gameInfo}>
                    <Text numberOfLines={1} style={styles.gameName}>{game.name}</Text>
                    <Text style={styles.mutedSmall}>{game.unlockedAchievements}/{game.totalAchievements} succès · {percent}%</Text>
                    <View style={styles.progressTrack}><View style={[styles.progressFill, { width: `${percent}%` }]} /></View>
                  </View>
                  {custom[String(game.appid)]?.isMissable && <Text style={styles.missableBadge}>MISSABLE</Text>}
                </Pressable>
              );
            })}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>Aperçu annuel</Text><Pressable onPress={() => router.push('/calendar')}><Text style={styles.link}>Calendrier complet →</Text></Pressable></View>
            <HuntingHeatmap completions={completions} />
          </View>
        </>
      )}
    </ScrollView>
  );
}

function StatCard({ label, value, detail, accent = false }: { label: string; value: string; detail: string; accent?: boolean }) {
  return (
    <View style={styles.statCard}>
      <Text style={[styles.statValue, accent && { color: COLORS.amber }]}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
      <Text style={styles.statDetail}>{detail}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 20, paddingBottom: 42, gap: 22, maxWidth: 1050, width: '100%', alignSelf: 'center' },
  loading: { flex: 1, backgroundColor: COLORS.bg, alignItems: 'center', justifyContent: 'center', gap: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  kicker: { color: COLORS.green, fontSize: 10, fontWeight: '800', letterSpacing: 1.5 },
  title: { color: COLORS.text, fontSize: 30, fontWeight: '900', marginTop: 4 },
  subtitle: { color: COLORS.muted, fontSize: 13, marginTop: 3 },
  profileButton: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 10, paddingHorizontal: 15, paddingVertical: 10 },
  profileButtonText: { color: COLORS.green, fontSize: 12, fontWeight: '800' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  statCard: { flexBasis: '47%', flexGrow: 1, minWidth: 130, backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, padding: 15, gap: 5 },
  statValue: { color: COLORS.green, fontSize: 27, fontWeight: '900' },
  statLabel: { color: COLORS.text, fontSize: 12, fontWeight: '700' },
  statDetail: { color: COLORS.muted, fontSize: 10 },
  section: { gap: 13 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  sectionTitle: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  link: { color: COLORS.green, fontSize: 11, fontWeight: '700' },
  gameRow: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 12, padding: 11 },
  gameArtwork: { width: 46, height: 46, backgroundColor: '#203429', borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  gameArtworkText: { fontSize: 20 },
  gameInfo: { flex: 1, gap: 4 },
  gameName: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  muted: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  mutedSmall: { color: COLORS.muted, fontSize: 10 },
  progressTrack: { height: 5, borderRadius: 4, backgroundColor: COLORS.border, overflow: 'hidden', marginTop: 3 },
  progressFill: { height: 5, backgroundColor: COLORS.green, borderRadius: 4 },
  missableBadge: { color: COLORS.amber, fontSize: 9, fontWeight: '900', backgroundColor: '#3A3018', paddingHorizontal: 7, paddingVertical: 5, borderRadius: 5, overflow: 'hidden' },
  emptyCard: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 16, padding: 20, gap: 12 },
  emptyTitle: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  primaryButton: { backgroundColor: COLORS.green, borderRadius: 10, padding: 13, alignItems: 'center' },
  primaryButtonText: { color: COLORS.bg, fontSize: 13, fontWeight: '800' },
});
