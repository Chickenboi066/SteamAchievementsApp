import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

export type GameStatus = 'playing' | 'backlog' | 'completed' | 'abandoned';
export type TopCategory = 'none' | 'favorite' | 'hardest' | 'disappointing';

export interface CustomGameData {
  appId: number;
  isMissable: boolean;
  difficulty: number;
  personalNotes: string;
  status: GameStatus;
  missableAchievements: string[];
  rating20: number | null;
  review: string;
  topCategory: TopCategory;
}

const STORAGE_KEY = 'steam-achievements-custom-games';

async function readAll(): Promise<Record<string, CustomGameData>> {
  try {
    const raw = Platform.OS === 'web'
      ? (typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null)
      : await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<CustomGameData>>;
    return Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, {
      ...createDefaultGameData(Number(key)), ...value,
      rating20: value.rating20 == null ? null : Math.min(20, Math.max(0, Number(value.rating20))),
      topCategory: value.topCategory ?? 'none',
      review: value.review ?? '',
    }]));
  } catch { return {}; }
}

async function writeAll(data: Record<string, CustomGameData>): Promise<void> {
  const raw = JSON.stringify(data);
  if (Platform.OS === 'web') {
    if (typeof window === 'undefined') throw new Error('Le stockage du navigateur est indisponible.');
    window.localStorage.setItem(STORAGE_KEY, raw);
  } else await AsyncStorage.setItem(STORAGE_KEY, raw);
}

export function createDefaultGameData(appId: number): CustomGameData {
  return { appId, isMissable: false, difficulty: 5, personalNotes: '', status: 'backlog', missableAchievements: [], rating20: null, review: '', topCategory: 'none' };
}
export async function getAllCustomGameData(): Promise<Record<string, CustomGameData>> { return readAll(); }
export async function getCustomGameData(appId: number): Promise<CustomGameData> {
  const all = await readAll();
  return all[String(appId)] ?? createDefaultGameData(appId);
}
export async function saveCustomGameData(data: CustomGameData): Promise<void> {
  const all = await readAll();
  all[String(data.appId)] = {
    ...data,
    difficulty: Math.min(10, Math.max(1, Math.round(data.difficulty))),
    rating20: data.rating20 == null ? null : Math.min(20, Math.max(0, Number(data.rating20))),
    review: data.review.slice(0, 600),
    missableAchievements: [...new Set(data.missableAchievements)],
  };
  await writeAll(all);
}