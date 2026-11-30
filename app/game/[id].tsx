import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, ImageBackground, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';
import { createDefaultGameData, getCustomGameData, saveCustomGameData, type CustomGameData, type TopCategory } from '@/services/storage/customGameData';
import { getAutomaticGameStatus, type SyncedSteamGame } from '@/services/steam/steamService';\nimport { getCommunityAchievementData, type CommunityAchievementData } from '@/services/steam/steamApi';

const COLORS = { bg: '#101923', card: '#182635', border: '#2B4358', green: '#66C0F4', text: '#E5F1FA', muted: '#91A8BA', amber: '#FBBF24', red: '#F87171' };

export default function GameDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const appId = Number(id);
  const [game, setGame] = useState<SyncedSteamGame | null>(null);
  const [custom, setCustom] = useState<CustomGameData>(createDefaultGameData(appId));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);\n  const [communityAchievements, setCommunityAchievements] = useState<CommunityAchievementData[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([getSteamLibrary(), getCustomGameData(appId), getCommunityAchievementData(appId)]).then(([library, data, community]) => {
      if (!active) return;
      setGame(library?.games.find((item) => item.appid === appId) ?? null);
      setCustom(data);\n      setCommunityAchievements(community);
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [appId]);

  const communityByName = useMemo(() => new Map(communityAchievements.map((achievement) => [achievement.apiname, achievement])), [communityAchievements]);\n\n  const unlockedByName = useMemo(() => new Map(
    (game?.achievements ?? []).map((achievement) => [achievement.apiname, achievement]),
  ), [game]);

  const updateCustom = async (next: CustomGameData) => {
    setCustom(next);
    setSaving(true);
    try { await saveCustomGameData(next); } finally { setSaving(false); }
  };

  if (loading) return <View style={styles.center}><ActivityIndicator color={COLORS.green} /></View>;
  if (!game) return <View style={styles.center}><Stack.Screen options={{ title: 'Jeu introuvable' }} /><Text style={styles.empty}>Jeu introuvable. Synchronise à nouveau ta bibliothèque Steam.</Text></View>;

  const percent = game.totalAchievements > 0 ? Math.round((game.unlockedAchievements / game.totalAchievements) * 100) : 0;
  const playtime = Math.round((game.playtime_forever ?? 0) / 60);
  const headerImage = `https://cdn.akamai.steamstatic.com/steam/apps/${appId}/header.jpg`;
  const automaticStatus = getAutomaticGameStatus(game);
  const statusLabels = { playing: 'En cours', backlog: 'À faire', completed: 'Terminé', abandoned: 'Abandonné' };
  const lastPlayed = game.rtime_last_played ? new Date(game.rtime_last_played * 1000).toLocaleDateString('fr-CA') : 'Date inconnue';

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: game.name, headerBackTitle: 'Retour' }} />
      <ImageBackground source={{ uri: headerImage }} style={styles.hero} imageStyle={styles.heroImage}>
        <View style={styles.heroOverlay}>
          <Text style={styles.heroTitle}>{game.name}</Text>
          <Text style={styles.heroMeta}>{playtime} h de jeu · {game.unlockedAchievements}/{game.totalAchievements} succès · {percent}%</Text>
        </View>
      </ImageBackground>

      <View style={styles.card}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Mon suivi personnel</Text>
          <Text style={styles.saved}>{saving ? 'Enregistrement…' : 'Sauvegardé'}</Text>
        </View>
        <Text style={styles.label}>Difficulté : {custom.difficulty}/10</Text>
        <View style={styles.difficultyRow}>
          {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => (
            <Pressable key={value} onPress={() => updateCustom({ ...custom, difficulty: value })} style={[styles.difficultyButton, custom.difficulty === value && styles.difficultySelected]}>
              <Text style={[styles.difficultyText, custom.difficulty === value && styles.difficultyTextSelected]}>{value}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, gap: 3 }}>
            <Text style={styles.label}>Succès manquables (Missable)</Text>
            <Text style={styles.hint}>Ce jeu contient des succès que l'on peut rater.</Text>
          </View>
          <Switch value={custom.isMissable} onValueChange={(value) => updateCustom({ ...custom, isMissable: value })} trackColor={{ false: COLORS.border, true: '#285B7A' }} thumbColor={custom.isMissable ? COLORS.green : '#AAB5AC'} />
        </View>
        <Text style={styles.label}>Statut automatique : {statusLabels[automaticStatus]}</Text>
        <Text style={styles.hint}>Dernière utilisation Steam : {lastPlayed}. Le statut est calculé automatiquement selon cette date.</Text>
        <Text style={styles.label}>Note personnelle : {custom.rating20 ?? '—'} / 20</Text>
        <View style={styles.statusRow}>
          {Array.from({ length: 11 }, (_, index) => index * 2).map((value) => (
            <Pressable key={value} onPress={() => updateCustom({ ...custom, rating20: value })} style={[styles.statusButton, custom.rating20 === value && styles.statusSelected]}>
              <Text style={[styles.statusText, custom.rating20 === value && styles.statusTextSelected]}>{value}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => updateCustom({ ...custom, rating20: null })} style={styles.statusButton}><Text style={styles.statusText}>Effacer</Text></Pressable>
        </View>
        <Text style={styles.label}>Classement personnel</Text>
        <View style={styles.statusRow}>
          {([{value:'none',label:'Aucun'},{value:'favorite',label:'Favori'},{value:'hardest',label:'Plus dur'},{value:'disappointing',label:'Décevant'}] as Array<{value:TopCategory;label:string}>).map((item) => (
            <Pressable key={item.value} onPress={() => updateCustom({ ...custom, topCategory: item.value })} style={[styles.statusButton, custom.topCategory === item.value && styles.statusSelected]}>
              <Text style={[styles.statusText, custom.topCategory === item.value && styles.statusTextSelected]}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.label}>Avis / critique (600 caractères max.)</Text>
        <TextInput value={custom.review} onChangeText={(value) => setCustom((current) => ({ ...current, review: value.slice(0, 600) }))} onBlur={() => updateCustom(custom)} multiline placeholder="Ton avis sur le jeu…" placeholderTextColor={COLORS.muted} style={styles.notes} maxLength={600} />
        <Text style={styles.label}>Notes personnelles</Text>
        <TextInput value={custom.personalNotes} onChangeText={(value) => setCustom((current) => ({ ...current, personalNotes: value }))} onBlur={() => updateCustom(custom)} multiline placeholder="Tes stratégies, rappels, astuces…" placeholderTextColor={COLORS.muted} style={styles.notes} />
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Succès ({game.achievementSchema.length})</Text>
        <Text style={styles.hint}>Marque individuellement les succès manquables ou buggués.</Text>
        {game.achievementSchema.length === 0 ? <Text style={styles.empty}>Les données de succès ne sont pas disponibles pour ce jeu.</Text> :
          game.achievementSchema.map((achievement) => {
            const playerAchievement = unlockedByName.get(achievement.name);
            const isUnlocked = playerAchievement?.achieved === 1;
            const communityInfo = communityByName.get(achievement.name);\n            const isCommunityMissable = communityInfo?.isMissable === true;\n            const isFlagged = custom.missableAchievements.includes(achievement.name) || isCommunityMissable;
            return (
              <View key={achievement.name} style={styles.achievementRow}>
                <View style={[styles.achievementIcon, isUnlocked && styles.achievementIconUnlocked]}>
                  {!!(isUnlocked ? achievement.icon : achievement.icongray || achievement.icon) ? (
                    <Image source={{ uri: isUnlocked ? achievement.icon : achievement.icongray || achievement.icon }} style={styles.achievementArtwork} resizeMode="contain" />
                  ) : <Text style={styles.achievementIconText}>{isUnlocked ? '✓' : '🔒'}</Text>}
                </View>
                <View style={styles.achievementInfo}>
                  <Text style={styles.achievementName}>{achievement.displayName || achievement.name}</Text>
                  {!!achievement.description && <Text style={styles.achievementDescription}>{achievement.description}</Text>}\n                  {isCommunityMissable && <View style={styles.communityMissableBadge}><Text style={styles.communityMissableText}>MISSABLE · COMMUNAUTÉ</Text></View>}\n                  {!!communityInfo?.hint && isCommunityMissable && <Text style={styles.communityHint}>{communityInfo.hint}</Text>}
                  <Text style={[styles.achievementState, isUnlocked && { color: COLORS.green }]}>
                    {isUnlocked
                      ? `Débloqué le ${new Date((playerAchievement?.unlocktime ?? 0) * 1000).toLocaleDateString('fr-CA')}`
                      : 'Verrouillé'}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={isFlagged ? 'Retirer le marqueur missable ou buggué' : 'Marquer comme missable ou buggué'}
                  onPress={() => {
                    const next = isFlagged
                      ? custom.missableAchievements.filter((name) => name !== achievement.name)
                      : [...custom.missableAchievements, achievement.name];
                    updateCustom({ ...custom, missableAchievements: next });
                  }}
                  style={[styles.flagButton, isFlagged && styles.flagButtonActive]}>
                  <Text style={[styles.flagText, isFlagged && styles.flagTextActive]}>{isFlagged ? 'Flagué' : 'Missable / Bug'}</Text>
                </Pressable>
              </View>
            );
          })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.bg },
  content: { padding: 16, paddingBottom: 45, gap: 16, maxWidth: 900, width: '100%', alignSelf: 'center' },
  center: { flex: 1, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center', padding: 24 },
  hero: { height: 190, justifyContent: 'flex-end', backgroundColor: COLORS.card },
  heroImage: { borderRadius: 15, opacity: 0.9 },
  heroOverlay: { backgroundColor: 'rgba(0,0,0,0.62)', padding: 16, gap: 5, borderBottomLeftRadius: 15, borderBottomRightRadius: 15 },
  heroTitle: { color: '#FFFFFF', fontSize: 24, fontWeight: '800' },
  heroMeta: { color: '#E5F1FA', fontSize: 12 },
  card: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, padding: 16, gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  saved: { color: COLORS.muted, fontSize: 10 },
  label: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  hint: { color: COLORS.muted, fontSize: 11, lineHeight: 17 },
  difficultyRow: { flexDirection: 'row', gap: 5 },
  difficultyButton: { flex: 1, paddingVertical: 9, borderRadius: 7, backgroundColor: COLORS.bg, alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  difficultySelected: { backgroundColor: '#19364B', borderColor: COLORS.green },
  difficultyText: { color: COLORS.muted, fontSize: 12, fontWeight: '700' },
  difficultyTextSelected: { color: COLORS.green },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  statusButton: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border },
  statusSelected: { backgroundColor: '#19364B', borderColor: COLORS.green },
  statusText: { color: COLORS.muted, fontSize: 11, fontWeight: '600' },
  statusTextSelected: { color: COLORS.green },
  notes: { minHeight: 95, textAlignVertical: 'top', color: COLORS.text, backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.border, borderRadius: 9, padding: 12, fontSize: 13 },
  achievementRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: 1, borderTopColor: COLORS.border },
  achievementIcon: { width: 34, height: 34, borderRadius: 8, backgroundColor: COLORS.bg, justifyContent: 'center', alignItems: 'center' },
  achievementIconUnlocked: { backgroundColor: '#19364B' },
  achievementArtwork: { width: 34, height: 34, borderRadius: 7 },
  achievementIconText: { color: COLORS.green, fontSize: 15 },
  achievementInfo: { flex: 1, gap: 3 },
  achievementName: { color: COLORS.text, fontSize: 13, fontWeight: '700' },
  achievementDescription: { color: COLORS.muted, fontSize: 11, lineHeight: 16 },
  achievementState: { color: COLORS.muted, fontSize: 10 },
  flagButton: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 7, paddingHorizontal: 8, paddingVertical: 7 },
  flagButtonActive: { borderColor: COLORS.amber, backgroundColor: '#3A3018' },\n  communityFlagButton: { borderColor: COLORS.red, backgroundColor: '#402126' },\n  communityMissableBadge: { alignSelf: 'flex-start', backgroundColor: '#402126', borderRadius: 4, paddingHorizontal: 6, paddingVertical: 3 },\n  communityMissableText: { color: COLORS.red, fontSize: 8, fontWeight: '900' },\n  communityHint: { color: COLORS.amber, fontSize: 10, lineHeight: 15 },
  flagText: { color: COLORS.muted, fontSize: 9, fontWeight: '700' },
  flagTextActive: { color: COLORS.amber },
  empty: { color: COLORS.muted, fontSize: 13, lineHeight: 20 },
});
