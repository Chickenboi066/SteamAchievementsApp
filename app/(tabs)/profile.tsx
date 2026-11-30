import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import { syncSteamLibrary, type SteamLibrarySyncResult } from '@/services/steam/steamService';
import { resolveSteamProfile, type SteamApiConfig } from '@/services/steam/steamApi';
import { saveSteamLibrary } from '@/services/storage/steamLibraryStorage';

WebBrowser.maybeCompleteAuthSession();

const STORAGE_KEY = 'steam-achievements-steamid';
const LEGACY_CREDENTIALS_KEY = 'steam-achievements-credentials';
const BACKEND_URL = (process.env.EXPO_PUBLIC_BACKEND_URL || (Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : 'https://steam-achievements-ap.vercel.app')).replace(/\/$/, '');
const COLORS = {
  background: '#101923',
  card: '#182635',
  border: '#2B4358',
  accent: '#66C0F4',
  text: '#E5F1FA',
  muted: '#91A8BA',
  danger: '#F87171',
};

async function readSteamId(): Promise<string> {
  if (Platform.OS === 'web') return typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) ?? '' : '';
  return await SecureStore.getItemAsync(STORAGE_KEY) ?? '';
}

async function saveSteamId(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, value);
}

function extractSteamId(url: string): string {
  try { return new URL(url).searchParams.get('steamId') ?? ''; } catch { return ''; }
}

export default function ProfileScreen() {
  const [steamId, setSteamId] = useState('');
  const [profileInput, setProfileInput] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isResolving, setIsResolving] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [status, setStatus] = useState('Non connecté');
  const [progress, setProgress] = useState({ current: 0, total: 0, game: '' });
  const [syncResult, setSyncResult] = useState<SteamLibrarySyncResult | null>(null);

  const acceptSteamId = async (value: string) => {
    if (!/^\d{17}$/.test(value)) return;
    setSteamId(value);
    await saveSteamId(value);
    setStatus('Profil Steam connecté');
  };

  useEffect(() => {
    let active = true;
    // Remove credentials saved by the previous client-side API-key flow.
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.localStorage.removeItem(LEGACY_CREDENTIALS_KEY);
    } else {
      void SecureStore.deleteItemAsync(LEGACY_CREDENTIALS_KEY).catch(() => undefined);
    }

    readSteamId().then((saved) => {
      if (active && saved) {
        setSteamId(saved);
        setStatus('Profil Steam chargé');
      }
    }).finally(() => { if (active) setIsLoading(false); });

    const handleUrl = (url: string) => {
      const id = extractSteamId(url);
      if (id) void acceptSteamId(id);
    };
    const subscription = Linking.addEventListener('url', ({ url }) => handleUrl(url));
    Linking.getInitialURL().then((url) => { if (url) handleUrl(url); });
    if (Platform.OS === 'web' && typeof window !== 'undefined') handleUrl(window.location.href);
    return () => { active = false; subscription.remove(); };
  }, []);

  const backendReady = Boolean(BACKEND_URL);
  const getConfig = (): SteamApiConfig => ({ steamId, backendUrl: BACKEND_URL });

  const signInWithSteam = async () => {
    if (!backendReady) {
      Alert.alert('Backend non configuré', 'Définis EXPO_PUBLIC_BACKEND_URL dans les variables d’environnement du frontend.');
      return;
    }
    // Always use the canonical production origin on web. Vercel Preview URLs
    // are intentionally not used because the backend allowlist must match returnTo exactly.
    const siteUrl = (process.env.EXPO_PUBLIC_SITE_URL || 'https://steam-achievements-ap.vercel.app').replace(/\/$/, '');
    const returnTo = Platform.OS === 'web'
      ? `${siteUrl}/profile?steamAuth=1`
      : Linking.createURL('steam-auth');
    const authUrl = `${BACKEND_URL}/api/auth/steam?returnTo=${encodeURIComponent(returnTo)}`;
    setStatus('Ouverture de Steam…');
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined') { window.location.href = authUrl; return; }
      const result = await WebBrowser.openAuthSessionAsync(authUrl, returnTo);
      if (result.type === 'success' && result.url) {
        const id = extractSteamId(result.url);
        if (id) await acceptSteamId(id);
        else setStatus('Connexion Steam terminée, identifiant introuvable.');
      } else if (result.type === 'cancel' || result.type === 'dismiss') {
        setStatus('Connexion annulée');
      }
    } catch (error) {
      setStatus('Erreur de connexion');
      Alert.alert('Connexion Steam impossible', error instanceof Error ? error.message : 'Une erreur est survenue.');
    }
  };

  const resolveProfile = async () => {
    if (!profileInput.trim()) {
      Alert.alert('Profil manquant', 'Entre un lien de profil Steam, un pseudo ou un SteamID64.');
      return;
    }
    setIsResolving(true);
    setStatus('Recherche du profil Steam…');
    try {
      const resolved = await resolveSteamProfile(profileInput.trim(), BACKEND_URL);
      await acceptSteamId(resolved);
      setProfileInput('');
    } catch (error) {
      setStatus('Profil introuvable');
      Alert.alert('Profil Steam introuvable', error instanceof Error ? error.message : 'Vérifie le lien ou le pseudo.');
    } finally {
      setIsResolving(false);
    }
  };

  const synchronize = async () => {
    if (!/^\d{17}$/.test(steamId)) {
      Alert.alert('Profil manquant', 'Connecte-toi avec Steam ou entre un profil public valide.');
      return;
    }
    setIsSyncing(true);
    setSyncResult(null);
    setProgress({ current: 0, total: 0, game: '' });
    setStatus('Connexion au backend Steam…');
    try {
      const result = await syncSteamLibrary(getConfig(), (current, total, game) => {
        setProgress({ current, total, game: game ?? '' });
        setStatus(total > 0 ? `Analyse de ${game ?? 'la bibliothèque'}…` : 'Lecture de la bibliothèque…');
      });
      await saveSteamLibrary(result);
      setSyncResult(result);
      setStatus(`Synchronisation terminée — ${result.games.length} jeux analysés`);
    } catch (error) {
      setStatus('Échec de la synchronisation');
      Alert.alert('Synchronisation impossible', error instanceof Error ? error.message : 'Une erreur est survenue.');
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Profil Steam</Text>
      <Text style={styles.subtitle}>Connecte ton compte Steam pour importer tes jeux et tes succès. Aucune clé API n’est nécessaire.</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Connexion officielle</Text>
        <Text style={styles.helper}>Steam OpenID confirme ton identité sans demander ton mot de passe ni exposer la clé API du serveur.</Text>
        <Pressable style={({ pressed }) => [styles.button, styles.steamButton, pressed && styles.pressed]} onPress={signInWithSteam} disabled={isLoading || isSyncing}>
          <Text style={styles.buttonText}>Se connecter avec Steam</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Ou entrer un profil public</Text>
        <Text style={styles.helper}>Tu peux consulter un profil public sans te connecter : lien steamcommunity.com/id/…, lien /profiles/… ou SteamID64.</Text>
        <TextInput
          value={profileInput}
          onChangeText={setProfileInput}
          placeholder="Lien de profil / pseudo / SteamID64"
          placeholderTextColor={COLORS.muted}
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
        <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={resolveProfile} disabled={isResolving || !backendReady}>
          {isResolving ? <ActivityIndicator color={COLORS.text} /> : <Text style={styles.buttonText}>Trouver ce profil public</Text>}
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Mon compte</Text>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: steamId ? COLORS.accent : COLORS.muted }]} />
          <Text style={styles.statusText}>{isLoading ? 'Chargement…' : status}</Text>
        </View>
        {steamId ? (
          <>
            <Text style={styles.steamId}>SteamID64 : {steamId}</Text>
            <Pressable style={({ pressed }) => [styles.button, styles.syncButton, (pressed || isSyncing) && styles.pressed]} onPress={synchronize} disabled={isLoading || isSyncing || !backendReady}>
              {isSyncing ? <ActivityIndicator color={COLORS.background} /> : <Text style={[styles.buttonText, { color: COLORS.background }]}>Synchroniser ma bibliothèque Steam</Text>}
            </Pressable>
          </>
        ) : (
          <Text style={styles.helper}>Aucun profil sélectionné pour le moment.</Text>
        )}
        {isSyncing && (
          <View style={styles.progressBox}>
            <ActivityIndicator color={COLORS.accent} />
            <Text style={styles.progressText}>{progress.total > 0 ? `${progress.current} / ${progress.total} jeux — ${progress.game}` : 'Récupération de la bibliothèque…'}</Text>
          </View>
        )}
        {syncResult && (
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>Synchronisation terminée</Text>
            <Text style={styles.resultText}>{syncResult.games.length} jeux · {syncResult.completedGames.length} complétés à 100 %</Text>
            {syncResult.failedGames.length > 0 && <Text style={styles.warningText}>{syncResult.failedGames.length} jeux n'ont pas pu être analysés (profil privé ou données indisponibles).</Text>}
            <Text style={styles.helper}>Dernière synchronisation : {new Date(syncResult.syncedAt).toLocaleString()}</Text>
          </View>
        )}
      </View>

      {!backendReady && <Text style={styles.warningText}>Le backend n’est pas configuré : ajoute EXPO_PUBLIC_BACKEND_URL aux variables d’environnement de l’application.</Text>}
      <Text style={styles.securityNote}>La clé API Steam reste exclusivement dans les variables secrètes du backend. Steam OpenID ne donne accès qu’aux données que Steam rend publiques : les profils et bibliothèques privés ne peuvent pas être lus par cette application.</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 24, paddingBottom: 48, gap: 22, maxWidth: 900, width: '100%', alignSelf: 'center' },
  title: { color: COLORS.text, fontSize: 34, fontWeight: '700', letterSpacing: -0.8 },
  subtitle: { color: COLORS.muted, fontSize: 14, lineHeight: 22, maxWidth: 650 },
  card: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 6, padding: 22, gap: 14 },
  sectionTitle: { color: COLORS.text, fontSize: 19, fontWeight: '600' },
  helper: { color: COLORS.muted, fontSize: 12, lineHeight: 18 },
  input: { color: COLORS.text, backgroundColor: COLORS.background, borderColor: COLORS.border, borderWidth: 1, borderRadius: 5, paddingHorizontal: 14, paddingVertical: 15, fontSize: 14 },
  button: { backgroundColor: COLORS.border, borderRadius: 5, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, marginTop: 3 },
  steamButton: { backgroundColor: '#1B2838' },
  syncButton: { backgroundColor: COLORS.accent },
  buttonText: { color: COLORS.text, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.75 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 5 },
  statusDot: { width: 9, height: 9, borderRadius: 5 },
  statusText: { color: COLORS.text, fontSize: 13, flex: 1 },
  steamId: { color: COLORS.text, fontSize: 12, fontVariant: ['tabular-nums'] },
  progressBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.background, borderRadius: 9, padding: 12 },
  progressText: { color: COLORS.muted, fontSize: 12, flex: 1 },
  resultBox: { borderTopColor: COLORS.border, borderTopWidth: 1, paddingTop: 12, gap: 5 },
  resultTitle: { color: COLORS.accent, fontWeight: '700', fontSize: 14 },
  resultText: { color: COLORS.text, fontSize: 13 },
  warningText: { color: '#FBBF24', fontSize: 12, lineHeight: 18 },
  securityNote: { color: COLORS.muted, fontSize: 11, lineHeight: 17, paddingHorizontal: 3 },
});
