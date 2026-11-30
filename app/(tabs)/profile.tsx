import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  Pressable,
  View,
} from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { syncSteamLibrary, type SteamLibrarySyncResult } from '@/services/steam/steamService';
import type { SteamApiConfig } from '@/services/steam/steamApi';
import { saveSteamLibrary } from '@/services/storage/steamLibraryStorage';

const STORAGE_KEY = 'steam-achievements-credentials';
const COLORS = {
  background: '#0D1410',
  card: '#16221B',
  border: '#23352A',
  accent: '#3FB950',
  text: '#E6F0E8',
  muted: '#91A397',
  danger: '#F87171',
};

async function readCredentials(): Promise<SteamApiConfig | null> {
  const raw = Platform.OS === 'web'
    ? (typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null)
    : await SecureStore.getItemAsync(STORAGE_KEY);

  if (!raw) return null;
  try {
    return JSON.parse(raw) as SteamApiConfig;
  } catch {
    return null;
  }
}

async function writeCredentials(config: SteamApiConfig): Promise<void> {
  const raw = JSON.stringify(config);
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') throw new Error('Le stockage du navigateur est indisponible.');
    window.localStorage.setItem(STORAGE_KEY, raw);
    return;
  }
  await SecureStore.setItemAsync(STORAGE_KEY, raw);
}

export default function ProfileScreen() {
  const [apiKey, setApiKey] = useState('');
  const [steamId, setSteamId] = useState('');
  const [proxyUrl, setProxyUrl] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [status, setStatus] = useState('Non connecté');
  const [progress, setProgress] = useState({ current: 0, total: 0, game: '' });
  const [syncResult, setSyncResult] = useState<SteamLibrarySyncResult | null>(null);

  useEffect(() => {
    let active = true;
    readCredentials()
      .then((saved) => {
        if (!active || !saved) return;
        setApiKey(saved.apiKey);
        setSteamId(saved.steamId);
        setProxyUrl(saved.corsProxyUrl ?? '');
        setStatus('Identifiants chargés');
      })
      .catch(() => {
        if (active) setStatus('Impossible de lire les identifiants sauvegardés');
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => { active = false; };
  }, []);

  const getConfig = (): SteamApiConfig => ({
    apiKey: apiKey.trim(),
    steamId: steamId.trim(),
    corsProxyUrl: proxyUrl.trim() || undefined,
  });

  const save = async () => {
    if (!apiKey.trim()) {
      Alert.alert('Clé API manquante', 'Entre ta clé API Steam.');
      return;
    }
    if (!/^\d{17}$/.test(steamId.trim())) {
      Alert.alert('SteamID64 invalide', 'Le SteamID64 doit contenir exactement 17 chiffres.');
      return;
    }

    try {
      await writeCredentials(getConfig());
      setStatus('Identifiants sauvegardés');
      Alert.alert('Enregistré', 'Tes paramètres Steam ont été sauvegardés sur cet appareil.');
    } catch (error) {
      setStatus('Erreur de sauvegarde');
      Alert.alert('Erreur', error instanceof Error ? error.message : 'Impossible de sauvegarder les paramètres.');
    }
  };

  const synchronize = async () => {
    if (!apiKey.trim() || !/^\d{17}$/.test(steamId.trim())) {
      Alert.alert('Informations manquantes', 'Entre une clé API Steam valide et un SteamID64 de 17 chiffres.');
      return;
    }

    setIsSyncing(true);
    setSyncResult(null);
    setProgress({ current: 0, total: 0, game: '' });
    setStatus('Connexion à Steam…');

    try {
      await writeCredentials(getConfig());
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
      <Text style={styles.subtitle}>Configure ton compte pour importer tes jeux et tes succès.</Text>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Identifiants Steam</Text>
        <Text style={styles.label}>Clé API Steam</Text>
        <TextInput
          value={apiKey}
          onChangeText={setApiKey}
          placeholder="Ta clé API Steam"
          placeholderTextColor={COLORS.muted}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          style={styles.input}
        />
        <Text style={styles.helper}>Obtiens ta clé sur steamcommunity.com/dev/apikey</Text>

        <Text style={styles.label}>SteamID64</Text>
        <TextInput
          value={steamId}
          onChangeText={setSteamId}
          placeholder="7656119XXXXXXXXXX"
          placeholderTextColor={COLORS.muted}
          keyboardType="numeric"
          autoCapitalize="none"
          style={styles.input}
        />

        <Text style={styles.label}>URL du proxy CORS (optionnel)</Text>
        <TextInput
          value={proxyUrl}
          onChangeText={setProxyUrl}
          placeholder="https://mon-proxy.example/api?url="
          placeholderTextColor={COLORS.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.input}
        />
        <Text style={styles.helper}>Le proxy doit accepter le paramètre ?url=… ou contenir le marqueur {'{url}'}.</Text>

        <Pressable style={({ pressed }) => [styles.button, pressed && styles.pressed]} onPress={save} disabled={isLoading || isSyncing}>
          <Text style={styles.buttonText}>Sauvegarder mes identifiants</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.sectionTitle}>Connexion et synchronisation</Text>
        <View style={styles.statusRow}>
          <View style={[styles.statusDot, { backgroundColor: status.includes('terminée') ? COLORS.accent : status.includes('Échec') ? COLORS.danger : COLORS.muted }]} />
          <Text style={styles.statusText}>{isLoading ? 'Chargement…' : status}</Text>
        </View>

        {isSyncing && (
          <View style={styles.progressBox}>
            <ActivityIndicator color={COLORS.accent} />
            <Text style={styles.progressText}>
              {progress.total > 0 ? `${progress.current} / ${progress.total} jeux — ${progress.game}` : 'Récupération de ta bibliothèque…'}
            </Text>
          </View>
        )}

        <Pressable style={({ pressed }) => [styles.button, styles.syncButton, (pressed || isSyncing) && styles.pressed]} onPress={synchronize} disabled={isLoading || isSyncing}>
          {isSyncing ? <ActivityIndicator color={COLORS.background} /> : <Text style={styles.buttonText}>Synchroniser ma bibliothèque Steam</Text>}
        </Pressable>

        {syncResult && (
          <View style={styles.resultBox}>
            <Text style={styles.resultTitle}>Résultat de la synchronisation</Text>
            <Text style={styles.resultText}>{syncResult.games.length} jeux dans ta bibliothèque</Text>
            <Text style={styles.resultText}>{syncResult.completedGames.length} jeux complétés à 100 %</Text>
            {syncResult.failedGames.length > 0 && (
              <Text style={styles.warningText}>{syncResult.failedGames.length} jeux n'ont pas pu être analysés (profil privé ou données indisponibles).</Text>
            )}
            <Text style={styles.helper}>Dernière synchronisation : {new Date(syncResult.syncedAt).toLocaleString()}</Text>
          </View>
        )}
      </View>

      <Text style={styles.securityNote}>
        {Platform.OS === 'web'
          ? 'Sur le Web, les identifiants sont enregistrés dans localStorage et ne sont pas chiffrés. Utilise uniquement un appareil de confiance.'
          : 'Sur mobile, les identifiants sont enregistrés avec expo-secure-store (Keychain iOS / Keystore Android).'}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: 20, paddingBottom: 40, gap: 16, maxWidth: 760, width: '100%', alignSelf: 'center' },
  title: { color: COLORS.text, fontSize: 28, fontWeight: '800' },
  subtitle: { color: COLORS.muted, fontSize: 14, lineHeight: 21, marginTop: -8 },
  card: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 16, padding: 18, gap: 10 },
  sectionTitle: { color: COLORS.text, fontSize: 18, fontWeight: '700', marginBottom: 4 },
  label: { color: COLORS.text, fontSize: 13, fontWeight: '600', marginTop: 7 },
  input: { color: COLORS.text, backgroundColor: COLORS.background, borderColor: COLORS.border, borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 12, fontSize: 14 },
  helper: { color: COLORS.muted, fontSize: 11, lineHeight: 16 },
  button: { backgroundColor: COLORS.border, borderRadius: 10, minHeight: 46, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 14, marginTop: 8 },
  syncButton: { backgroundColor: COLORS.accent },
  buttonText: { color: COLORS.text, fontWeight: '700', fontSize: 14, textAlign: 'center' },
  pressed: { opacity: 0.75 },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingVertical: 5 },
  statusDot: { width: 9, height: 9, borderRadius: 5 },
  statusText: { color: COLORS.text, fontSize: 13, flex: 1 },
  progressBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.background, borderRadius: 9, padding: 12 },
  progressText: { color: COLORS.muted, fontSize: 12, flex: 1 },
  resultBox: { borderTopColor: COLORS.border, borderTopWidth: 1, paddingTop: 12, gap: 5 },
  resultTitle: { color: COLORS.accent, fontWeight: '700', fontSize: 14 },
  resultText: { color: COLORS.text, fontSize: 13 },
  warningText: { color: '#FBBF24', fontSize: 12, lineHeight: 18 },
  securityNote: { color: COLORS.muted, fontSize: 11, lineHeight: 17, paddingHorizontal: 3 },
});
