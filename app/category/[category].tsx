import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';
import { getAutomaticGameStatus, type SyncedSteamGame } from '@/services/steam/steamService';
import { DEFAULT_LIBRARY_THEME, getLibraryTheme, LIBRARY_THEME_STORAGE_KEY, LIBRARY_THEMES, type LibraryThemeId } from '@/constants/libraryThemes';

type CategoryId = 'playing' | 'nearly' | 'completed' | 'abandoned' | 'backlog' | 'moment';
const CATEGORY_LABELS: Record<CategoryId, string> = {
  playing: 'En cours',
  nearly: 'Plus qu’un effort',
  completed: 'Mes 100 %',
  abandoned: 'Jeux abandonnés',
  backlog: 'À découvrir',
  moment: 'Jeu du moment',
};

function isComplete(game: SyncedSteamGame) {
  return game.totalAchievements > 0 && game.unlockedAchievements === game.totalAchievements;
}
function getProgress(game: SyncedSteamGame) {
  return game.totalAchievements > 0 ? Math.round((game.unlockedAchievements / game.totalAchievements) * 100) : 0;
}

export default function CategoryScreen() {
  const { category } = useLocalSearchParams<{ category: string }>();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [games, setGames] = useState<SyncedSteamGame[]>([]);
  const [themeId, setThemeId] = useState<LibraryThemeId>(DEFAULT_LIBRARY_THEME);
  const [loading, setLoading] = useState(true);
  const theme = getLibraryTheme(themeId);
  const categoryId = (category ?? 'playing') as CategoryId;
  const title = CATEGORY_LABELS[categoryId] ?? 'Bibliothèque';

  useEffect(() => {
    let active = true;
    Promise.all([getSteamLibrary(), AsyncStorage.getItem(LIBRARY_THEME_STORAGE_KEY)]).then(([library, savedTheme]) => {
      if (!active) return;
      setGames(library?.games ?? []);
      if (savedTheme && LIBRARY_THEMES.some((item) => item.id === savedTheme)) setThemeId(savedTheme as LibraryThemeId);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const categoryGames = useMemo(() => {
    const ordered = [...games].sort((a, b) => (b.playtime_forever ?? 0) - (a.playtime_forever ?? 0));
    switch (categoryId) {
      case 'playing': return ordered.filter((game) => getAutomaticGameStatus(game) === 'playing');
      case 'completed': return ordered.filter(isComplete);
      case 'abandoned': return ordered.filter((game) => getAutomaticGameStatus(game) === 'abandoned');
      case 'backlog': return ordered.filter((game) => getAutomaticGameStatus(game) === 'backlog');
      case 'nearly': return ordered.filter((game) => getProgress(game) >= 75 && !isComplete(game)).sort((a, b) => getProgress(b) - getProgress(a));
      case 'moment': { const cutoff = Math.floor((Date.now() - 14 * 24 * 60 * 60 * 1000) / 1000); const now = Math.floor(Date.now() / 1000); return ordered.filter((game) => (game.rtime_last_played ?? 0) >= cutoff && (game.rtime_last_played ?? 0) <= now).sort((a, b) => (b.rtime_last_played ?? 0) - (a.rtime_last_played ?? 0)); }
      default: return [];
    }
  }, [games, categoryId]);

  const layoutWidth = Math.min(width, 1240);
  const columns = layoutWidth >= 700 ? 3 : 2;
  const horizontalPadding = layoutWidth >= 700 ? 30 : 18;
  const gap = 14;
  const cardWidth = Math.max(110, (layoutWidth - horizontalPadding * 2 - gap * (columns - 1)) / columns);

  if (loading) return <View style={[styles.center, { backgroundColor: theme.background }]}><ActivityIndicator color={theme.accent} size="large" /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: theme.background }}>
      <Stack.Screen options={{ title }} />
      <ScrollView contentContainerStyle={[styles.content, { paddingHorizontal: horizontalPadding, maxWidth: 1240 }]}>
        <View style={styles.heading}>
          <Pressable onPress={() => router.back()} style={[styles.back, { borderColor: theme.border, backgroundColor: theme.surface }]}>
            <Text style={[styles.backText, { color: theme.accent }]}>‹ Retour</Text>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
            <Text style={[styles.subtitle, { color: theme.muted }]}>{categoryGames.length} jeu{categoryGames.length > 1 ? 'x' : ''}</Text>
          </View>
        </View>

        {categoryGames.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.emptyTitle, { color: theme.text }]}>Aucun jeu dans cette catégorie</Text>
            <Text style={[styles.subtitle, { color: theme.muted }]}>Cette section se remplira automatiquement selon ton activité Steam.</Text>
          </View>
        ) : (
          <View style={styles.grid}>
            {categoryGames.map((game) => (
              <Pressable key={game.appid} onPress={() => router.push({ pathname: '/game/[id]', params: { id: String(game.appid) } })} style={[styles.card, { width: cardWidth, backgroundColor: theme.surface, borderColor: theme.border }]}>
                <Image source={{ uri: `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/library_600x900.jpg` }} style={styles.poster} resizeMode="cover" />
                <View style={styles.overlay}>
                  <Text style={styles.gameName} numberOfLines={2}>{game.name}</Text>
                  <View style={styles.metaRow}>
                    {isComplete(game) && <Image source={{ uri: 'https://store.steampowered.com/favicon.ico' }} style={styles.steamIcon} resizeMode="contain" />}
                    <Text style={styles.percent}>{getProgress(game)} %</Text>
                    <Text style={styles.fraction}>{game.unlockedAchievements}/{game.totalAchievements}</Text>
                  </View>
                  <View style={styles.track}><View style={[styles.fill, { width: `${getProgress(game)}%`, backgroundColor: theme.accent }]} /></View>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  content: { width: '100%', alignSelf: 'center', paddingTop: 22, paddingBottom: 50, gap: 22 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  back: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9 },
  backText: { fontSize: 12, fontWeight: '800' },
  title: { fontSize: 25, fontWeight: '900' },
  subtitle: { fontSize: 12, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, justifyContent: 'flex-start' },
  card: { height: 280, borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  poster: { width: '100%', height: '100%' },
  overlay: { position: 'absolute', left: 0, right: 0, bottom: 0, padding: 10, paddingTop: 28, gap: 6, backgroundColor: 'rgba(4, 7, 10, 0.9)' },
  gameName: { color: '#FFFFFF', fontSize: 12, fontWeight: '900', minHeight: 30 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  steamIcon: { width: 13, height: 13 },
  percent: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  fraction: { marginLeft: 'auto', color: '#CAD3DC', fontSize: 9 },
  track: { height: 3, backgroundColor: 'rgba(255,255,255,0.24)', borderRadius: 3, overflow: 'hidden' },
  fill: { height: '100%' },
  empty: { borderWidth: 1, borderRadius: 12, padding: 20, gap: 7 },
  emptyTitle: { fontSize: 17, fontWeight: '900' },
});
