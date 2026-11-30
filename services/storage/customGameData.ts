import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export type GameStatus = 'playing' | 'backlog' | 'completed' | 'abandoned';

export interface CustomGameData {
  appId: number;
  isMissable: boolean;
  difficulty: number;
  personalNotes: string;
  status: GameStatus;
  missableAchievements: string[];
}

const STORAGE_KEY = 'steam-achievements-custom-games';

async function readAll(): Promise<Record<string, CustomGameData>> {
  try {
    const raw = Platform.OS === 'web'
      ? (typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null)
      : await AsyncStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) as Record<string, CustomGameData> : {};
  } catch {
    return {};
  }
}

async function writeAll(data: Record<string, CustomGameData>): Promise<void> {
  const raw = JSON.stringify(data);
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') throw new Error('Le stockage du navigateur est indisponible.');
    window.localStorage.setItem(STORAGE_KEY, raw);
  } else {
    await AsyncStorage.setItem(STORAGE_KEY, raw);
  }
}

export function createDefaultGameData(appId: number): CustomGameData {
  return {
    appId,
    isMissable: false,
    difficulty: 5,
    personalNotes: '',
    status: 'backlog',
    missableAchievements: [],
  };
}

export async function getAllCustomGameData(): Promise<Record<string, CustomGameData>> {
  return readAll();
}

export async function getCustomGameData(appId: number): Promise<CustomGameData> {
  const all = await readAll();
  return all[String(appId)] ?? createDefaultGameData(appId);
}

export async function saveCustomGameData(data: CustomGameData): Promise<void> {
  const all = await readAll();
  all[String(data.appId)] = {
    ...data,
    difficulty: Math.min(10, Math.max(1, Math.round(data.difficulty))),
    missableAchievements: [...new Set(data.missableAchievements)],
  };
  await writeAll(all);
}
