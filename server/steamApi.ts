const STEAM_API = 'https://api.steampowered.com';

function apiKey(): string {
  const key = process.env.STEAM_API_KEY;
  if (!key) throw new Error('Le serveur ne possède pas la variable STEAM_API_KEY.');
  return key;
}

export function isSteamId64(value: string): boolean {
  return /^\d{17}$/.test(value);
}

export async function steamRequest<T>(
  path: string,
  params: Record<string, string | number | boolean>,
): Promise<T> {
  const url = new URL(path, STEAM_API);
  url.searchParams.set('key', apiKey());
  Object.entries(params).forEach(([name, value]) => url.searchParams.set(name, String(value)));

  const response = await fetch(url);
  if (!response.ok) throw new Error(`Steam API a répondu HTTP ${response.status}.`);
  const data = await response.json() as T;
  return data;
}

export async function resolveSteamProfile(input: string): Promise<string> {
  const value = input.trim();
  if (isSteamId64(value)) return value;

  let vanity = value;
  if (/^https?:\/\//i.test(value)) {
    const parsed = new URL(value);
    if (!['steamcommunity.com', 'www.steamcommunity.com'].includes(parsed.hostname.toLowerCase())) {
      throw new Error('Entre une URL steamcommunity.com valide.');
    }
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts[0] === 'profiles' && parts[1] && isSteamId64(parts[1])) return parts[1];
    if (parts[0] === 'id' && parts[1]) vanity = parts[1];
    else throw new Error('URL Steam non reconnue. Utilise /id/pseudo ou /profiles/SteamID64.');
  } else {
    vanity = value.replace(/^@/, '').replace(/^id\//, '');
  }

  if (!/^[a-zA-Z0-9_-]{2,64}$/.test(vanity)) {
    throw new Error('Pseudo Steam invalide.');
  }

  const data = await steamRequest<{ response?: { success?: number; steamid?: string; message?: string } }>(
    '/ISteamUser/ResolveVanityURL/v1/',
    { vanityurl: vanity },
  );
  if (data.response?.success !== 1 || !data.response.steamid || !isSteamId64(data.response.steamid)) {
    throw new Error(data.response?.message || 'Ce pseudo Steam est introuvable.');
  }
  return data.response.steamid;
}
