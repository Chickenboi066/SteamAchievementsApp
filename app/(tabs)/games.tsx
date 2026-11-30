import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';
import { getAllCustomGameData, type CustomGameData } from '@/services/storage/customGameData';
import type { SyncedSteamGame } from '@/services/steam/steamService';

type Filter = 'all' | 'completed' | 'playing' | 'backlog' | 'missable';

const COLORS = { bg: '#0D1410', card: '#16221B', border: '#23352A', green: '#3FB950', text: '#E6F0E8', muted: '#91A397', amber: '#FBBF24' };

export default function GamesScreen() {
  const router = useRouter();
  const [games, setGames] = useState<SyncedSteamGame[]>([]);
  const [custom, setCustom] = useState<Record<string, CustomGameData>>({});
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([getSteamLibrary(), getAllCustomGameData()]).then(([library, data]) => {
      if (!active) return;
      setGames(library?.games ?? []);
      setCustom(data);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const visibleGames = useMemo(() => games.filter((game) => {
    const extra = custom[String(game.appid)];
    const matchesSearch = (game.name ?? '').toLowerCase().includes(query.toLowerCase());
    const status = extra?.status ?? 'backlog';
    const matchesFilter =
      filter === 'all' ||
      (filter === 'completed' && game.totalAchievements > 0 && game.unlockedAchievements === game.totalAchievements) ||
      (filter === 'playing' && status === 'playing') ||
      (filter === 'backlog' && status === 'backlog') ||
      (filter === 'missable' && (extra?.isMissable ?? false));
    return matchesSearch && matchesFilter;
  }), [games, custom, query, filter]);

  const filters: Array<{ key: Filter; label: string }> = [
    { key: 'all', label: 'Tous' }, { key: 'completed', label: '100%' },
    { key: 'playing', label: 'En cours' }, { key: 'backlog', label: 'À faire' },
    { key: 'missable', label: 'Missables' },
  ];

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.green} /></View>;

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Ma bibliothèque</Text>
      <Text style={styles.subtitle}>{games.length} jeux synchronisés depuis Steam</Text>
      <TextInput value={query} onChangeText={setQuery} placeholder="Rechercher un jeu…" placeholderTextColor={COLORS.muted} style={styles.search} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {filters.map((item) => (
          <Pressable key={item.key} onPress={() => setFilter(item.key)} style={[styles.filter, filter === item.key && styles.filterActive]}>
            <Text style={[styles.filterText, filter === item.key && styles.filterTextActive]}>{item.label}</Text>
          </Pressable>
        ))}
      </ScrollView>
      {games.length === 0 ? (
        <View style={styles.empty}><Text style={styles.emptyTitle}>Aucun jeu synchronisé</Text><Text style={styles.emptyText}>Configure ton compte Steam dans l'onglet Profile, puis lance une synchronisation.</Text></View>
      ) : visibleGames.length === 0 ? (
        <Text style={styles.emptyText}>Aucun jeu ne correspond à cette recherche.</Text>
      ) : visibleGames.map((game) => {
        const extra = custom[String(game.appid)];
        const difficulty = extra?.difficulty ?? 5;
        const complete = game.totalAchievements > 0 && game.unlockedAchievements === game.totalAchievements;
        const progress = game.totalAchievements > 0 ? `${game.unlockedAchievements}/${game.totalAchievements}` : 'Succès indisponibles';
        return (
          <Pressable key={game.appid} onPress={() => router.push({ pathname: '/game/[id]', params: { id: String(game.appid) } })} style={styles.gameCard}>
            <Image source={{ uri: `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg` }} style={styles.gameImage} />
            <View style={styles.gameInfo}>
              <Text numberOfLines={2} style={styles.gameName}>{game.name}</Text>
              <Text style={styles.progress}>{progress} succès {complete ? '· 100%' : ''}</Text>
              <View style={styles.badges}>
                <Text style={styles.badge}>Difficulté {difficulty}/10</Text>
                {extra?.isMissable && <Text style={styles.missable}>Missable</Text>}
              </View>
            </View>
            <Text style={styles.chevron}>›</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 18, paddingBottom: 40, gap: 14, maxWidth: 950, width: '100%', alignSelf: 'center' },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.bg },
  title: { color: COLORS.text, fontSize: 28, fontWeight: '800' },
  subtitle: { color: COLORS.muted, fontSize: 13, marginTop: -8 },
  search: { backgroundColor: COLORS.card, color: COLORS.text, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, padding: 13 },
  filters: { gap: 8, paddingVertical: 2 },
  filter: { paddingHorizontal: 13, paddingVertical: 9, borderRadius: 20, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  filterActive: { backgroundColor: '#1D3A26', borderColor: COLORS.green },
  filterText: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  filterTextActive: { color: COLORS.green },
  gameCard: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 13, padding: 10 },
  gameImage: { width: 112, height: 52, borderRadius: 6, backgroundColor: COLORS.border },
  gameInfo: { flex: 1, gap: 5 },
  gameName: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  progress: { color: COLORS.muted, fontSize: 11 },
  badges: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  badge: { color: COLORS.green, backgroundColor: '#1D3A26', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, fontSize: 10, overflow: 'hidden' },
  missable: { color: COLORS.amber, backgroundColor: '#3A3018', paddingHorizontal: 7, paddingVertical: 3, borderRadius: 5, fontSize: 10, overflow: 'hidden' },
  chevron: { color: COLORS.muted, fontSize: 24, paddingHorizontal: 4 },
  empty: { backgroundColor: COLORS.card, borderRadius: 14, padding: 20, gap: 8, borderWidth: 1, borderColor: COLORS.border },
  emptyTitle: { color: COLORS.text, fontSize: 17, fontWeight: '700' },
  emptyText: { color: COLORS.muted, fontSize: 13, lineHeight: 20 },
});
