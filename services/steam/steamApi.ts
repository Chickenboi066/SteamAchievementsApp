import { Platform } from 'react-native';

export interface SteamApiConfig {
  steamId: string;
  backendUrl?: string;
}

export interface SteamOwnedGame {
  appid: number;
  name?: string;
  playtime_forever?: number;
  img_icon_url?: string;
}

export interface SteamAchievementSchema {
  name: string;
  defaultvalue?: number;
  displayName?: string;
  hidden?: number;
  description?: string;
  icon?: string;
  icongray?: string;
}

export interface SteamPlayerAchievement {
  apiname: string;
  achieved: number;
  unlocktime: number;
  name?: string;
  description?: string;
}

export class SteamApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'SteamApiError';
  }
}

const PRODUCTION_BACKEND_URL = 'https://steam-achievements-ap.vercel.app';

function getBackendUrl(config?: SteamApiConfig): string {
  const configured = (config?.backendUrl || process.env.EXPO_PUBLIC_BACKEND_URL || '').trim();
  const base = configured || (
    Platform.OS === 'web'
      ? (typeof window !== 'undefined' ? window.location.origin : PRODUCTION_BACKEND_URL)
      : PRODUCTION_BACKEND_URL
  );
  return base.replace(/\/$/, '');
}

async function request<T>(action: string, params: Record<string, string | number> = {}, config?: SteamApiConfig): Promise<T> {
  const url = new URL('/api/steam', getBackendUrl(config));
  url.searchParams.set('action', action);
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, String(value)));
  let response: Response;
  try {
    response = await fetch(url.toString(), { headers: { Accept: 'application/json' } });
  } catch {
    throw new SteamApiError('Impossible de joindre le serveur Steam. Vérifie ta connexion.');
  }
  const payload = await response.json() as T & { error?: string };
  if (!response.ok) throw new SteamApiError(payload.error || `Erreur serveur HTTP ${response.status}.`, response.status);
  return payload;
}

export async function resolveSteamProfile(profile: string, backendUrl?: string): Promise<string> {
  const data = await request<{ steamId: string }>('resolve', { profile }, { steamId: '', backendUrl });
  return data.steamId;
}

export async function getOwnedGames(config: SteamApiConfig): Promise<SteamOwnedGame[]> {
  if (!/^\d{17}$/.test(config.steamId)) throw new SteamApiError('SteamID64 invalide.');
  const data = await request<{ games?: SteamOwnedGame[] }>('owned', { steamId: config.steamId }, config);
  return data.games ?? [];
}

export async function getSchemaForGame(config: SteamApiConfig, appId: number): Promise<SteamAchievementSchema[]> {
  return request<SteamAchievementSchema[]>('schema', { appId }, config);
}

export async function getPlayerAchievements(config: SteamApiConfig, appId: number): Promise<SteamPlayerAchievement[]> {
  return request<SteamPlayerAchievement[]>('achievements', { steamId: config.steamId, appId }, config);
}

export async function testSteamConnection(config: SteamApiConfig): Promise<void> {
  await getOwnedGames(config);
}
