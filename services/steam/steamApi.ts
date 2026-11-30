export interface SteamApiConfig {
  apiKey: string;
  steamId: string;
  corsProxyUrl?: string;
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

interface OwnedGamesResponse {
  response?: { game_count?: number; games?: SteamOwnedGame[] };
}

interface SchemaResponse {
  game?: {
    gameName?: string;
    gameVersion?: string;
    availableGameStats?: { achievements?: SteamAchievementSchema[] };
  };
}

interface PlayerAchievementsResponse {
  playerstats?: {
    success?: boolean;
    error?: string;
    gameName?: string;
    achievements?: SteamPlayerAchievement[];
  };
}

const STEAM_API_BASE = 'https://api.steampowered.com';

export class SteamApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'SteamApiError';
  }
}

function buildUrl(
  endpoint: string,
  params: Record<string, string | number | boolean>,
  proxyUrl?: string,
): string {
  const target = new URL(endpoint, STEAM_API_BASE);
  Object.entries(params).forEach(([key, value]) => {
    target.searchParams.set(key, String(value));
  });

  const targetUrl = target.toString();
  const proxy = proxyUrl?.trim();

  if (!proxy) return targetUrl;
  if (proxy.includes('{url}')) {
    return proxy.replace('{url}', encodeURIComponent(targetUrl));
  }

  const separator = proxy.includes('?') ? (proxy.endsWith('?') || proxy.endsWith('&') ? '' : '&') : '?';
  return `${proxy}${separator}url=${encodeURIComponent(targetUrl)}`;
}

async function request<T>(
  endpoint: string,
  params: Record<string, string | number | boolean>,
  proxyUrl?: string,
): Promise<T> {
  const url = buildUrl(endpoint, params, proxyUrl);
  let response: Response;

  try {
    response = await fetch(url, { headers: { Accept: 'application/json' } });
  } catch {
    throw new SteamApiError(
      proxyUrl
        ? 'Impossible de joindre Steam via le proxy. Vérifie son URL et sa configuration CORS.'
        : 'Impossible de joindre Steam. Sur navigateur, configure un proxy CORS compatible.',
    );
  }

  if (!response.ok) {
    throw new SteamApiError(`Steam a répondu avec le statut HTTP ${response.status}.`, response.status);
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new SteamApiError('La réponse de Steam n’est pas un JSON valide.');
  }
}

function validateCredentials(config: SteamApiConfig): void {
  if (!config.apiKey.trim()) throw new SteamApiError('La clé API Steam est obligatoire.');
  if (!/^\d{17}$/.test(config.steamId.trim())) {
    throw new SteamApiError('Le SteamID64 doit contenir exactement 17 chiffres.');
  }
}

export async function getOwnedGames(config: SteamApiConfig): Promise<SteamOwnedGame[]> {
  validateCredentials(config);
  const data = await request<OwnedGamesResponse>(
    '/IPlayerService/GetOwnedGames/v1/',
    {
      key: config.apiKey.trim(),
      steamid: config.steamId.trim(),
      include_appinfo: true,
      include_played_free_games: true,
    },
    config.corsProxyUrl,
  );

  if (!data.response) throw new SteamApiError('Steam n’a pas retourné de bibliothèque. Vérifie la confidentialité de ton profil.');
  return data.response.games ?? [];
}

export async function getSchemaForGame(
  config: SteamApiConfig,
  appId: number,
): Promise<SteamAchievementSchema[]> {
  validateCredentials(config);
  const data = await request<SchemaResponse>(
    '/ISteamUserStats/GetSchemaForGame/v2/',
    { key: config.apiKey.trim(), appid: appId, l: 'french' },
    config.corsProxyUrl,
  );
  return data.game?.availableGameStats?.achievements ?? [];
}

export async function getPlayerAchievements(
  config: SteamApiConfig,
  appId: number,
): Promise<SteamPlayerAchievement[]> {
  validateCredentials(config);
  const data = await request<PlayerAchievementsResponse>(
    '/ISteamUserStats/GetPlayerAchievements/v1/',
    {
      key: config.apiKey.trim(),
      steamid: config.steamId.trim(),
      appid: appId,
      l: 'french',
    },
    config.corsProxyUrl,
  );

  const playerStats = data.playerstats;
  if (!playerStats?.success) {
    throw new SteamApiError(playerStats?.error || 'Steam ne permet pas de lire les succès de ce jeu.');
  }
  return playerStats.achievements ?? [];
}

export async function testSteamConnection(config: SteamApiConfig): Promise<void> {
  await getOwnedGames(config);
}
