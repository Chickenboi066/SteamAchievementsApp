import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import type { SteamLibrarySyncResult } from '@/services/steam/steamService';

const STORAGE_KEY = 'steam-achievements-library';

export async function saveSteamLibrary(result: SteamLibrarySyncResult): Promise<void> {
  const raw = JSON.stringify(result);
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') throw new Error('Le stockage du navigateur est indisponible.');
    window.localStorage.setItem(STORAGE_KEY, raw);
  } else {
    await AsyncStorage.setItem(STORAGE_KEY, raw);
  }
}

export async function getSteamLibrary(): Promise<SteamLibrarySyncResult | null> {
  try {
    const raw = Platform.OS === 'web'
      ? (typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null)
      : await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as SteamLibrarySyncResult : null;
  } catch {
    return null;
  }
}
