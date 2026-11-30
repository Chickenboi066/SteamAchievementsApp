import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';
import { getAllCustomGameData, type CustomGameData } from '@/services/storage/customGameData';
import { getAutomaticGameStatus, type SyncedSteamGame } from '@/services/steam/steamService';
import {
  DEFAULT_LIBRARY_THEME,
  getLibraryTheme,
  LIBRARY_THEME_STORAGE_KEY,
  LIBRARY_THEMES,
  type LibraryThemeId,
} from '@/constants/libraryThemes';

type Filter = 'all' | 'completed' | 'playing' | 'abandoned' | 'backlog' | 'missable' | 'moment';

function isComplete(game: SyncedSteamGame): boolean {
  return game.totalAchievements > 0 && game.unlockedAchievements === game.totalAchievements;
}

function progressPercent(game: SyncedSteamGame): number {
  return game.totalAchievements > 0
    ? Math.round((game.unlockedAchievements / game.totalAchievements) * 100)
    : 0;
}

export default function GamesScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const compact = width < 600;
  const [games, setGames] = useState<SyncedSteamGame[]>([]);
  const [custom, setCustom] = useState<Record<string, CustomGameData>>({});
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [themeId, setThemeId] = useState<LibraryThemeId>(DEFAULT_LIBRARY_THEME);
  const [loading, setLoading] = useState(true);
  const theme = getLibraryTheme(themeId);

  useEffect(() => {
    let active = true;
    Promise.all([
      getSteamLibrary(),
      getAllCustomGameData(),
      AsyncStorage.getItem(LIBRARY_THEME_STORAGE_KEY),
      AsyncStorage.getItem('steam-library-theme-default-v2'),
    ]).then(([library, data, savedTheme, defaultVersion]) => {
      if (!active) return;
      setGames(library?.games ?? []);
      setCustom(data);
      if (!defaultVersion) {
        setThemeId('steam');
        void AsyncStorage.setItem(LIBRARY_THEME_STORAGE_KEY, 'steam');
        void AsyncStorage.setItem('steam-library-theme-default-v2', '1');
      } else if (savedTheme && LIBRARY_THEMES.some((item) => item.id === savedTheme)) {
        setThemeId(savedTheme as LibraryThemeId);
      }
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const changeTheme = async (id: LibraryThemeId) => {
    setThemeId(id);
    try {
      await AsyncStorage.setItem(LIBRARY_THEME_STORAGE_KEY, id);
    } catch {
      // The selected theme remains active for the current session.
    }
  };

  const twoWeeksAgo = Math.floor((Date.now() - 14 * 24 * 60 * 60 * 1000) / 1000);

  const matches = useMemo(() => games.filter((game) => {
    const extra = custom[String(game.appid)];
    const matchesSearch = (game.name ?? '').toLowerCase().includes(query.trim().toLowerCase());
    const status = getAutomaticGameStatus(game);
    const matchesFilter =
      filter === 'all' ||
      (filter === 'completed' && isComplete(game)) ||
      (filter === 'playing' && status === 'playing') ||
      (filter === 'abandoned' && status === 'abandoned') ||
      (filter === 'backlog' && status === 'backlog') ||
      (filter === 'missable' && (Boolean(extra?.isMissable) || Boolean(game.communityAchievements?.some((achievement) => achievement.isMissable)))) ||
      (filter === 'moment' && (game.rtime_last_played ?? 0) >= twoWeeksAgo);
    return matchesSearch && matchesFilter;
  }), [games, custom, query, filter]);

  const sortedByPlaytime = useMemo(
    () => [...games].sort((a, b) => (b.playtime_forever ?? 0) - (a.playtime_forever ?? 0)),
    [games],
  );
  const completed = useMemo(() => games.filter(isComplete), [games]);
  const playing = useMemo(
    () => sortedByPlaytime.filter((game) => {
      return getAutomaticGameStatus(game) === 'playing';
    }),
    [sortedByPlaytime, custom],
  );
  const nearlyComplete = useMemo(
    () => [...games].filter((game) => progressPercent(game) >= 75 && !isComplete(game))
      .sort((a, b) => progressPercent(b) - progressPercent(a)),
    [games],
  );
  const backlog = useMemo(
    () => sortedByPlaytime.filter((game) => getAutomaticGameStatus(game) === 'backlog'),
    [sortedByPlaytime, custom],
  );
  const abandoned = useMemo(
    () => sortedByPlaytime.filter((game) => getAutomaticGameStatus(game) === 'abandoned'),
    [sortedByPlaytime],
  );
  const momentGames = useMemo(
    () => [...games]
      .filter((game) => (game.rtime_last_played ?? 0) >= twoWeeksAgo && (game.rtime_last_played ?? 0) <= Math.floor(Date.now() / 1000))
      .sort((a, b) => (b.rtime_last_played ?? 0) - (a.rtime_last_played ?? 0)),
    [games],
  );
  const featured = sortedByPlaytime[0] ?? games[0];

  const filters: Array<{ key: Filter; label: string }> = [
    { key: 'all', label: 'Tout voir' },
    { key: 'playing', label: 'En cours' },
    { key: 'completed', label: '100 %' },
    { key: 'abandoned', label: 'Abandonnés' },
    { key: 'backlog', label: 'À faire' },
    { key: 'missable', label: 'Missables' },
    { key: 'moment', label: 'Jeu du moment' },
  ];

  const openGame = (appId: number) =>
    router.push({ pathname: '/game/[id]', params: { id: String(appId) } });

  const openCategory = (category: string) =>
    router.push({ pathname: '/category/[category]', params: { category } });

  if (loading) {
    return (
      <View style={[styles.loading, { backgroundColor: theme.background }]}>
        <ActivityIndicator color={theme.accent} size="large" />
        <Text style={{ color: theme.muted, marginTop: 12 }}>Chargement de ta bibliothèque…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentContainerStyle={styles.content}>
      <View style={styles.topBar}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.eyebrow, { color: theme.accent }]}>STEAM COLLECTION</Text>
          <Text style={[styles.title, { color: theme.text }]}>Ma bibliothèque</Text>
          <Text style={[styles.subtitle, { color: theme.muted }]}>
            {games.length} jeux · {completed.length} complétés à 100 %
          </Text>
        </View>
        <View style={[styles.libraryCount, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.countValue, { color: theme.accent }]}>{games.length}</Text>
          <Text style={[styles.countLabel, { color: theme.muted }]}>JEUX</Text>
        </View>
      </View>

      <View style={styles.themeSection}>
        <Text style={[styles.themeHeading, { color: theme.muted }]}>APPARENCE</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.themeList}>
          {LIBRARY_THEMES.map((item) => {
            const selected = item.id === themeId;
            return (
              <Pressable
                key={item.id}
                onPress={() => void changeTheme(item.id)}
                style={[
                  styles.themeOption,
                  { backgroundColor: item.surface, borderColor: selected ? item.accent : item.border },
                  selected && { borderWidth: 2 },
                ]}>
                <View style={styles.themeSwatches}>
                  <View style={[styles.swatch, { backgroundColor: item.background }]} />
                  <View style={[styles.swatch, { backgroundColor: item.accent }]} />
                  <View style={[styles.swatch, { backgroundColor: item.surfaceAlt }]} />
                </View>
                <Text style={[styles.themeName, { color: item.text }]}>{item.name}</Text>
                <Text style={[styles.themeDescription, { color: item.muted }]}>{item.description}</Text>
                {selected && <Text style={[styles.selectedLabel, { color: item.accent }]}>ACTIF</Text>}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      <TextInput
        value={query}
        onChangeText={setQuery}
        placeholder="Rechercher dans ma bibliothèque…"
        placeholderTextColor={theme.muted}
        style={[styles.search, { backgroundColor: theme.surface, borderColor: theme.border, color: theme.text }]}
      />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
        {filters.map((item) => {
          const selected = filter === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => setFilter(item.key)}
              style={[
                styles.filter,
                { backgroundColor: theme.surface, borderColor: theme.border },
                selected && { backgroundColor: theme.accentSoft, borderColor: theme.accent },
              ]}>
              <Text style={[styles.filterText, { color: selected ? theme.accent : theme.muted }]}>{item.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {games.length === 0 ? (
        <View style={[styles.empty, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.emptyTitle, { color: theme.text }]}>Ta bibliothèque est vide</Text>
          <Text style={[styles.emptyText, { color: theme.muted }]}>
            Connecte ton compte Steam et synchronise tes jeux depuis ton profil.
          </Text>
          <Pressable onPress={() => router.push('/profile')} style={[styles.primaryButton, { backgroundColor: theme.accent }]}>
            <Text style={[styles.primaryButtonText, { color: theme.background }]}>Ouvrir mon profil Steam</Text>
          </Pressable>
        </View>
      ) : query.trim() || filter !== 'all' ? (
        <View style={styles.resultsSection}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {matches.length} résultat{matches.length > 1 ? 's' : ''}
          </Text>
          {matches.length === 0
            ? <Text style={{ color: theme.muted }}>Aucun jeu ne correspond à ta recherche.</Text>
            : <View style={styles.resultsGrid}>
                {matches.map((game) => (
                  <PosterCard key={game.appid} game={game} theme={theme} width={compact ? 126 : 156} onPress={() => openGame(game.appid)} />
                ))}
              </View>}
        </View>
      ) : (
        <>
          {featured && (
            <Pressable onPress={() => openGame(featured.appid)} style={[styles.featured, { backgroundColor: theme.surface, borderColor: theme.border }]}>
              <Image
                source={{ uri: `https://cdn.akamai.steamstatic.com/steam/apps/${featured.appid}/header.jpg` }}
                style={StyleSheet.absoluteFill}
                resizeMode="cover"
              />
              <View style={styles.featuredShade} />
              <View style={styles.featuredContent}>
                <Text style={[styles.featuredEyebrow, { color: theme.accent }]}>À LA UNE · LE PLUS JOUÉ</Text>
                <Text style={styles.featuredTitle} numberOfLines={2}>{featured.name}</Text>
                <Text style={styles.featuredMeta}>
                  {Math.floor((featured.playtime_forever ?? 0) / 60).toLocaleString('fr-CA')} heures jouées
                  {featured.totalAchievements > 0 ? ` · ${progressPercent(featured)} % des succès` : ''}
                </Text>
                <View style={[styles.featuredButton, { backgroundColor: theme.accent }]}>
                  <Text style={[styles.featuredButtonText, { color: theme.background }]}>Voir le jeu  ›</Text>
                </View>
              </View>
            </Pressable>
          )}

          <GameRail title="Jeu du moment" subtitle="Lancé au cours des 14 derniers jours" category="moment" games={momentGames} theme={theme} cardWidth={compact ? 126 : 156} onOpen={openGame} onSeeAll={openCategory} />
          <GameRail title="En cours" subtitle="Tes jeux récemment lancés" category="playing" games={playing} theme={theme} cardWidth={compact ? 126 : 156} onOpen={openGame} onSeeAll={openCategory} />
          <GameRail title="Plus qu'un effort" subtitle="Les jeux proches du 100 %" category="nearly" games={nearlyComplete} theme={theme} cardWidth={compact ? 126 : 156} onOpen={openGame} onSeeAll={openCategory} />
          <GameRail title="Mes 100 %" subtitle="Les jeux terminés à 100 %" category="completed" games={completed} theme={theme} cardWidth={compact ? 126 : 156} onOpen={openGame} onSeeAll={openCategory} />
          <GameRail title="Jeux abandonnés" subtitle="Sans activité depuis plus de 30 jours" category="abandoned" games={abandoned} theme={theme} cardWidth={compact ? 126 : 156} onOpen={openGame} onSeeAll={openCategory} />
          <GameRail title="À découvrir" subtitle="Les jeux jamais lancés" category="backlog" games={backlog} theme={theme} cardWidth={compact ? 126 : 156} onOpen={openGame} onSeeAll={openCategory} />
        </>
      )}
    </ScrollView>
  );
}

function GameRail({
  title, subtitle, category, games, theme, cardWidth, onOpen, onSeeAll,
}: {
  title: string;
  subtitle: string;
  category: string;
  games: SyncedSteamGame[];
  theme: ReturnType<typeof getLibraryTheme>;
  cardWidth: number;
  onOpen: (appId: number) => void;
  onSeeAll: (category: string) => void;
}) {
  if (games.length === 0) return null;
  return (
    <View style={styles.rail}>
      <View style={styles.railHeading}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.sectionSubtitle, { color: theme.muted }]}>{subtitle}</Text>
        </View>
        <Pressable onPress={() => onSeeAll(category)} accessibilityRole="button" accessibilityLabel={`Voir tous les jeux de la catégorie ${title}`} style={styles.seeAll}><Text style={[styles.railCount, { color: theme.accent }]}>{games.length}</Text><Text style={[styles.seeAllArrow, { color: theme.accent }]}>›</Text></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.railList}>
        {games.map((game) => (
          <PosterCard key={game.appid} game={game} theme={theme} width={cardWidth} onPress={() => onOpen(game.appid)} />
        ))}
      </ScrollView>
    </View>
  );
}

function PosterCard({
  game, theme, width, onPress,
}: {
  game: SyncedSteamGame;
  theme: ReturnType<typeof getLibraryTheme>;
  width: number;
  onPress: () => void;
}) {
  const [fallback, setFallback] = useState(false);
  const percent = progressPercent(game);
  const complete = isComplete(game);
  const image = fallback
    ? `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/header.jpg`
    : `https://cdn.akamai.steamstatic.com/steam/apps/${game.appid}/library_600x900.jpg`;

  return (
    <Pressable onPress={onPress} style={[styles.poster, { width, borderColor: theme.border, backgroundColor: theme.surface }]}>
      <Image
        source={{ uri: image }}
        style={styles.posterImage}
        resizeMode="cover"
        onError={() => { if (!fallback) setFallback(true); }}
      />
      <View style={styles.posterOverlay}>
        <Text style={styles.posterName} numberOfLines={2}>{game.name}</Text>
        <View style={styles.posterProgressRow}>
          <View style={styles.posterPercentWrap}>
            {complete && <Image source={{ uri: 'https://store.steampowered.com/favicon.ico' }} style={styles.steamCompleteIcon} resizeMode="contain" />}
            <Text style={[styles.posterPercent, { color: complete ? theme.accent : '#FFFFFF' }]}>{complete ? '100 %' : game.totalAchievements > 0 ? `${percent} %` : 'N/D'}</Text>
          </View>
          <Text style={styles.posterFraction}>
            {game.totalAchievements > 0 ? `${game.unlockedAchievements}/${game.totalAchievements}` : 'Succès N/D'}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${percent}%`, backgroundColor: complete ? theme.accent : '#FFFFFF' }]} />
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingTop: 22, paddingBottom: 54, gap: 22, width: '100%', maxWidth: 1240, alignSelf: 'center' },
  loading: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  eyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 2 },
  title: { fontSize: 30, fontWeight: '900', marginTop: 3 },
  subtitle: { fontSize: 12, marginTop: 4 },
  libraryCount: { minWidth: 68, borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, alignItems: 'center' },
  countValue: { fontSize: 21, fontWeight: '900' },
  countLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  themeSection: { gap: 9 },
  themeHeading: { fontSize: 9, fontWeight: '900', letterSpacing: 1.5 },
  themeList: { gap: 9, paddingVertical: 2 },
  themeOption: { width: 122, minHeight: 92, borderWidth: 1, borderRadius: 10, padding: 9, gap: 4 },
  themeSwatches: { flexDirection: 'row', gap: 4, marginBottom: 3 },
  swatch: { width: 15, height: 15, borderRadius: 5 },
  themeName: { fontSize: 11, fontWeight: '900' },
  themeDescription: { fontSize: 9 },
  selectedLabel: { fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  search: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 13, fontSize: 13 },
  filters: { gap: 8, paddingVertical: 1 },
  filter: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 13, paddingVertical: 9 },
  filterText: { fontSize: 11, fontWeight: '800' },
  featured: { height: 250, borderWidth: 1, borderRadius: 16, overflow: 'hidden', justifyContent: 'flex-end' },
  featuredShade: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(5, 8, 12, 0.68)' },
  featuredContent: { padding: 20, gap: 7, alignItems: 'flex-start' },
  featuredEyebrow: { fontSize: 9, fontWeight: '900', letterSpacing: 1.6 },
  featuredTitle: { color: '#FFFFFF', fontSize: 25, fontWeight: '900', maxWidth: 560 },
  featuredMeta: { color: '#E4EAF0', fontSize: 11 },
  featuredButton: { marginTop: 5, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 7 },
  featuredButtonText: { fontSize: 10, fontWeight: '900' },
  rail: { gap: 12 },
  railHeading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  sectionTitle: { fontSize: 18, fontWeight: '900' },
  sectionSubtitle: { fontSize: 10, marginTop: 3 },
  railCount: { fontSize: 12, fontWeight: '900' },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 4, paddingVertical: 4 },
  seeAllArrow: { fontSize: 27, lineHeight: 28, fontWeight: '300' },
  railList: { gap: 12, paddingBottom: 4 },
  poster: { height: 238, borderWidth: 1, borderRadius: 10, overflow: 'hidden' },
  posterImage: { width: '100%', height: '100%' },
  posterOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 9, paddingTop: 25, paddingBottom: 9, backgroundColor: 'rgba(4, 7, 10, 0.88)', gap: 5 },
  posterName: { color: '#FFFFFF', fontSize: 11, fontWeight: '900', minHeight: 28 },
  posterProgressRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 },
  posterPercent: { fontSize: 10, fontWeight: '900' },
  posterPercentWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  steamCompleteIcon: { width: 13, height: 13 },
  posterFraction: { color: '#CAD3DC', fontSize: 8 },
  progressTrack: { height: 3, backgroundColor: 'rgba(255,255,255,0.24)', borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 3 },
  resultsSection: { gap: 13 },
  resultsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  empty: { borderWidth: 1, borderRadius: 14, padding: 20, gap: 10 },
  emptyTitle: { fontSize: 18, fontWeight: '900' },
  emptyText: { fontSize: 12, lineHeight: 19 },
  primaryButton: { alignSelf: 'flex-start', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 8, marginTop: 3 },
  primaryButtonText: { fontSize: 10, fontWeight: '900' },
});
