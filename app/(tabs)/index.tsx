import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Platform,
  useWindowDimensions,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useRouter } from 'expo-router';
import HuntingHeatmap, { type CalendarCompletion } from '@/components/calendar/HuntingHeatmap';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';
import { getAllCustomGameData, type CustomGameData } from '@/services/storage/customGameData';
import { getPlayerSummary, type SteamPlayerSummary } from '@/services/steam/steamApi';
import type { SyncedSteamGame } from '@/services/steam/steamService';
import { STEAM_CLASSIC } from '@/constants/designSystem';

const COLORS = {
  background: STEAM_CLASSIC.colors.background,
  card: STEAM_CLASSIC.colors.surface,
  border: STEAM_CLASSIC.colors.border,
  green: STEAM_CLASSIC.colors.accent,
  text: STEAM_CLASSIC.colors.text,
  muted: STEAM_CLASSIC.colors.muted,
  gold: STEAM_CLASSIC.colors.warning,
};
const STEAM_ID_KEY = 'steam-achievements-steamid';
const CURRENT_YEAR = new Date().getFullYear();

async function readSteamId(): Promise<string> {
  if (Platform.OS === 'web') {
    return typeof window !== 'undefined' ? window.localStorage.getItem(STEAM_ID_KEY) ?? '' : '';
  }
  return (await SecureStore.getItemAsync(STEAM_ID_KEY)) ?? '';
}
export default function ShowcaseScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isWide = width >= 900;
  const [games, setGames] = useState<SyncedSteamGame[]>([]);
  const [custom, setCustom] = useState<Record<string, CustomGameData>>({});
  const [completions, setCompletions] = useState<CalendarCompletion[]>([]);
  const [player, setPlayer] = useState<SteamPlayerSummary | null>(null);
  const [steamId, setSteamId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    (async () => {
      const [library, customData, id] = await Promise.all([
        getSteamLibrary(),
        getAllCustomGameData(),
        readSteamId(),
      ]);
      if (!active) return;

      const ownedGames = library?.games ?? [];
      setGames(ownedGames);
      setCustom(customData);
      setSteamId(id);

      const byDate = new Map<string, Array<{ name: string; appId: number }>>();
      (library?.completedGames ?? []).forEach((game) => {
        const names = byDate.get(game.completionDate) ?? [];
        names.push({ name: game.name, appId: game.appId });
        byDate.set(game.completionDate, names);
      });
      setCompletions(Array.from(byDate, ([date, names]) => ({ date, games: names })));

      if (id) {
        try {
          const summary = await getPlayerSummary(id);
          if (active) setPlayer(summary);
        } catch {
          // The dashboard remains usable if the public profile summary is unavailable.
        }
      }
    })()
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const completed = useMemo(
    () => games.filter((game) => game.totalAchievements > 0 && game.unlockedAchievements === game.totalAchievements),
    [games],
  );
  const started = useMemo(
    () => games.filter((game) => game.unlockedAchievements > 0 || (game.playtime_forever ?? 0) > 0),
    [games],
  );
  const totalUnlocked = useMemo(
    () => games.reduce((total, game) => total + game.unlockedAchievements, 0),
    [games],
  );
  const totalAchievements = useMemo(
    () => games.reduce((total, game) => total + game.totalAchievements, 0),
    [games],
  );
  const average = totalAchievements > 0 ? Math.round((totalUnlocked / totalAchievements) * 100) : 0;
  const totalMinutes = games.reduce((total, game) => total + (game.playtime_forever ?? 0), 0);
  const totalHours = Math.floor(totalMinutes / 60);
  const backlogCount = games.filter((game) => (custom[String(game.appid)]?.status ?? 'backlog') === 'backlog').length;
  const reviewCount = Object.values(custom).filter((data) => data.rating20 !== null || data.review.trim().length > 0).length;
  const missableCount = games.filter((game) => custom[String(game.appid)]?.isMissable || game.communityAchievements?.some((achievement) => achievement.isMissable)).length;

  const launchedThisYear = games.filter((game) => {
    if (!('rtime_last_played' in game) || typeof game.rtime_last_played !== 'number') return false;
    return new Date(game.rtime_last_played * 1000).getFullYear() === CURRENT_YEAR;
  }).length;
  const completedThisYear = completed.filter((game) => game.completionDate?.startsWith(String(CURRENT_YEAR))).length;

  const favoriteGames = useMemo(() => {
    const favorites = games.filter((game) => custom[String(game.appid)]?.topCategory === 'favorite');
    const source = favorites.length > 0
      ? favorites
      : [...completed].sort((a, b) => (b.completionDate ?? '').localeCompare(a.completionDate ?? ''));
    return source.slice(0, 8);
  }, [games, custom, completed]);

  const openGame = (appId: number) => router.push({ pathname: '/game/[id]', params: { id: String(appId) } });

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator color={COLORS.green} size="large" />
        <Text style={styles.muted}>Chargement du profil gamer…</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.profileHeader}>
        {player?.avatarfull ? (
          <Image source={{ uri: player.avatarfull }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarPlaceholder]}>
            <Text style={styles.avatarPlaceholderText}>♛</Text>
          </View>
        )}
        <View style={styles.profileIdentity}>
          <Text style={styles.eyebrow}>STEAM HUNTER PROFILE</Text>
          <Text style={styles.playerName} numberOfLines={1}>
            {player?.personaname ?? (steamId ? 'Chasseur Steam' : 'Profil non connecté')}
          </Text>
          <View style={styles.identityMeta}>
            <View style={styles.hunterBadge}><Text style={styles.hunterBadgeText}>✦ Chasseur Steam</Text></View>
            <Text style={styles.profileSubtitle}>
              {games.length} jeux · {completed.length} platines · {totalHours.toLocaleString('fr-CA')} h
            </Text>
          </View>
        </View>
      </View>

      <View style={styles.statsGrid}>
        <StatCard icon="🎮" value={games.length.toLocaleString('fr-CA')} label="Jeux possédés" isWide={isWide} />
        <StatCard icon="▶" value={started.length.toLocaleString('fr-CA')} label="Commencés" isWide={isWide} />
        <StatCard icon="🏆" value={completed.length.toLocaleString('fr-CA')} label="100 % (Platines)" isWide={isWide} />
        <StatCard icon="◷" value={totalHours.toLocaleString('fr-CA')} label="Temps de jeu (h)" isWide={isWide} />
        <StatCard icon="✧" value={totalUnlocked.toLocaleString('fr-CA')} label="Succès débloqués" isWide={isWide} />
        <StatCard icon="◉" value={average + '%'} label="Taux moyen" isWide={isWide} />
      </View>

      <View style={styles.yearSummary}>
        <View style={styles.yearTitleBlock}>
          <Text style={styles.yearLabel}>RÉCAPITULATIF ANNUEL</Text>
          <Text style={styles.yearValue}>{CURRENT_YEAR}</Text>
        </View>
        <View style={styles.yearMetric}>
          <Text style={styles.yearMetricValue}>{launchedThisYear}</Text>
          <Text style={styles.yearMetricLabel}>Jeux lancés</Text>
        </View>
        <View style={styles.yearMetric}>
          <Text style={styles.yearMetricValue}>{completedThisYear}</Text>
          <Text style={styles.yearMetricLabel}>100 % obtenus</Text>
        </View>
        <Pressable style={styles.calendarButton} onPress={() => router.push('/calendar')}>
          <Text style={styles.calendarButtonText}>Calendrier ↗</Text>
        </Pressable>
      </View>

      <View style={styles.quickGrid}>
        <QuickTile icon="▤" title="À faire" subtitle="Backlog" count={backlogCount} onPress={() => router.push('/games')} isWide={isWide} />
        <QuickTile icon="✎" title="Mes Avis" subtitle="Notes & critiques" count={reviewCount} onPress={() => router.push('/tops')} isWide={isWide} />
        <QuickTile icon="⚠" title="Missables" subtitle="Jeux à surveiller" count={missableCount} onPress={() => router.push('/games')} isWide={isWide} />
        <QuickTile icon="♛" title="Records / Tops" subtitle="Hall of fame" onPress={() => router.push('/tops')} isWide={isWide} />
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Mes Jeux Favoris</Text>
            <Text style={styles.sectionCaption}>
              {games.some((game) => custom[String(game.appid)]?.topCategory === 'favorite')
                ? 'Ta sélection personnelle'
                : 'Tes derniers 100 % — marque tes favoris depuis une fiche'}
            </Text>
          </View>
          <Pressable onPress={() => router.push('/games')}>
            <Text style={styles.sectionLink}>Bibliothèque →</Text>
          </Pressable>
        </View>

        {favoriteGames.length === 0 ? (
          <View style={styles.emptyFavorites}>
            <Text style={styles.emptyFavoritesTitle}>Ta vitrine attend ses premières platines</Text>
            <Text style={styles.muted}>Synchronise ta bibliothèque Steam pour afficher tes jaquettes ici.</Text>
            <Pressable style={styles.emptyButton} onPress={() => router.push('/profile')}>
              <Text style={styles.emptyButtonText}>Synchroniser Steam</Text>
            </Pressable>
          </View>
        ) : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.posterList}>
            {favoriteGames.map((game) => (
              <PosterCard key={game.appid} game={game} onPress={() => openGame(game.appid)} />
            ))}
          </ScrollView>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeading}>
          <View>
            <Text style={styles.sectionTitle}>Calendrier des platines</Text>
            <Text style={styles.sectionCaption}>Tes 100 % au fil de l’année</Text>
          </View>
          <Pressable onPress={() => router.push('/calendar')}>
            <Text style={styles.sectionLink}>Tout voir →</Text>
          </Pressable>
        </View>
        <HuntingHeatmap completions={completions} />
      </View>
    </ScrollView>
  );
}

function StatCard({ icon, value, label, isWide }: { icon: string; value: string; label: string; isWide: boolean }) {
  return (
    <View style={[styles.statCard, { flexBasis: isWide ? '14.5%' : '29%' }]}>
      <Text style={styles.statIcon}>{icon}</Text>
      <Text style={styles.statValue} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function QuickTile({
  icon, title, subtitle, count, onPress, isWide,
}: {
  icon: string; title: string; subtitle: string; count?: number; onPress: () => void; isWide: boolean;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.quickTile, { flexBasis: isWide ? '22%' : '46%' }]}>
      <View style={styles.quickTileTop}>
        <Text style={styles.quickIcon}>{icon}</Text>
        {count !== undefined && <Text style={styles.quickCount}>{count}</Text>}
      </View>
      <Text style={styles.quickTitle}>{title}</Text>
      <Text style={styles.quickSubtitle}>{subtitle}</Text>
    </Pressable>
  );
}

function PosterCard({ game, onPress }: { game: SyncedSteamGame; onPress: () => void }) {
  const [useHeaderFallback, setUseHeaderFallback] = useState(false);
  const imageUrl = useHeaderFallback
    ? `https://steamcdn-a.akamaihd.net/steam/apps/${game.appid}/header.jpg`
    : `https://steamcdn-a.akamaihd.net/steam/apps/${game.appid}/library_600x900.jpg`;
  const unlocked = game.unlockedAchievements;
  const total = game.totalAchievements;
  const playtime = game.playtime_forever ?? 0;
  const hours = Math.floor(playtime / 60);
  const minutes = playtime % 60;
  const isComplete = total > 0 && unlocked === total;

  return (
    <Pressable onPress={onPress} style={styles.posterCard}>
      <Image
        source={{ uri: imageUrl }}
        style={styles.posterImage}
        resizeMode="cover"
        onError={() => { if (!useHeaderFallback) setUseHeaderFallback(true); }}
      />
      <View style={styles.posterOverlay}>
        <Text style={[styles.posterProgress, isComplete && styles.posterComplete]}>
          {isComplete ? '✓ 100%' : total > 0 ? `${unlocked}/${total}` : 'Succès N/D'}
        </Text>
        <Text style={styles.posterTime}>{hours}h {minutes}m</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: STEAM_CLASSIC.spacing.lg, paddingBottom: 48, gap: STEAM_CLASSIC.spacing.xl, width: '100%', maxWidth: STEAM_CLASSIC.layout.contentMaxWidth, alignSelf: 'center' },
  loading: { flex: 1, backgroundColor: COLORS.background, justifyContent: 'center', alignItems: 'center', gap: 10 },
  muted: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },

  profileHeader: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 5 },
  avatar: { width: 86, height: 86, borderRadius: 43, borderWidth: 2, borderColor: COLORS.green, backgroundColor: COLORS.card },
  avatarPlaceholder: { justifyContent: 'center', alignItems: 'center' },
  avatarPlaceholderText: { color: COLORS.gold, fontSize: 38 },
  profileIdentity: { flex: 1, minWidth: 0, gap: 5 },
  eyebrow: { color: COLORS.green, fontSize: 10, fontWeight: '700', letterSpacing: 1.5 },
  playerName: { color: COLORS.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.6 },
  identityMeta: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  hunterBadge: { backgroundColor: '#19364B', borderColor: '#315B3B', borderWidth: 1, borderRadius: 20, paddingHorizontal: 9, paddingVertical: 4 },
  hunterBadgeText: { color: COLORS.green, fontSize: 9, fontWeight: '900' },
  profileSubtitle: { color: COLORS.muted, fontSize: 11 },

  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 1, backgroundColor: COLORS.border, borderWidth: 1, borderColor: COLORS.border },
  statCard: { flexGrow: 1, flexBasis: '30%', minWidth: 130, backgroundColor: COLORS.card, padding: 16, gap: 5 },
  statIcon: { display: 'none' },
  statValue: { color: COLORS.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.5 },
  statLabel: { color: COLORS.muted, fontSize: 11, lineHeight: 15, fontWeight: '500' },

  yearSummary: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: STEAM_CLASSIC.radius.lg, padding: 14 },
  yearTitleBlock: { minWidth: 68, gap: 2 },
  yearLabel: { color: COLORS.muted, fontSize: 8, fontWeight: '900', letterSpacing: 1 },
  yearValue: { color: COLORS.green, fontSize: 23, fontWeight: '900' },
  yearMetric: { flex: 1, minWidth: 75, gap: 2 },
  yearMetricValue: { color: COLORS.text, fontSize: 18, fontWeight: '900' },
  yearMetricLabel: { color: COLORS.muted, fontSize: 9 },
  calendarButton: { backgroundColor: '#19364B', borderColor: '#315B3B', borderWidth: 1, borderRadius: 8, paddingHorizontal: 11, paddingVertical: 9 },
  calendarButtonText: { color: COLORS.green, fontSize: 10, fontWeight: '900' },

  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9, justifyContent: 'space-between' },
  quickTile: { flexGrow: 0, minWidth: 0, minHeight: 105, backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: STEAM_CLASSIC.radius.lg, padding: 14, justifyContent: 'space-between' },
  quickTileTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  quickIcon: { color: COLORS.green, fontSize: 19, fontWeight: '900' },
  quickCount: { color: COLORS.green, fontSize: 16, fontWeight: '900' },
  quickTitle: { color: COLORS.text, fontSize: 13, fontWeight: '900' },
  quickSubtitle: { color: COLORS.muted, fontSize: 9 },

  section: { gap: 12 },
  sectionHeading: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
  sectionTitle: { color: COLORS.text, fontSize: 21, fontWeight: '600', letterSpacing: -0.3 },
  sectionCaption: { color: COLORS.muted, fontSize: 10, marginTop: 3 },
  sectionLink: { color: COLORS.green, fontSize: 10, fontWeight: '900' },
  posterList: { gap: 12, paddingBottom: 4 },
  posterCard: { width: 158, height: 236, borderRadius: 5, overflow: 'hidden', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  posterImage: { width: '100%', height: '100%' },
  posterOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 9, paddingVertical: 9, backgroundColor: 'rgba(5, 12, 8, 0.88)', gap: 3 },
  posterProgress: { color: COLORS.text, fontSize: 12, fontWeight: '900' },
  posterComplete: { color: COLORS.green },
  posterTime: { color: '#C1CEC4', fontSize: 9, fontWeight: '700' },
  emptyFavorites: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 12, padding: 18, gap: 8 },
  emptyFavoritesTitle: { color: COLORS.text, fontSize: 14, fontWeight: '900' },
  emptyButton: { alignSelf: 'flex-start', backgroundColor: COLORS.green, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 9, marginTop: 3 },
  emptyButtonText: { color: COLORS.background, fontSize: 10, fontWeight: '900' },
});
