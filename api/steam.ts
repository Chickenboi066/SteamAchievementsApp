import type { ApiRequest, ApiResponse } from '../server/http';
import { first, jsonError, setPublicCors } from '../server/http';
import { isSteamId64, resolveSteamProfile, steamRequest } from '../server/steamApi';

type OwnedGames = { response?: { game_count?: number; games?: Array<Record<string, unknown>> } };
type Schema = { game?: { availableGameStats?: { achievements?: Array<Record<string, unknown>> } } };
type PlayerAchievements = { playerstats?: { success?: boolean; error?: string; achievements?: Array<Record<string, unknown>> } };

export default async function handler(req: ApiRequest, res: ApiResponse): Promise<void> {
  setPublicCors(res);
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET') { jsonError(res, 405, 'Méthode non autorisée.'); return; }

  try {
    const action = first(req.query.action);
    if (action === 'resolve') {
      const profile = first(req.query.profile);
      if (!profile) { jsonError(res, 400, 'Le lien ou pseudo Steam est obligatoire.'); return; }
      res.status(200).json({ steamId: await resolveSteamProfile(profile) });
      return;
    }

    if (action === 'owned') {
      const steamId = first(req.query.steamId);
      if (!isSteamId64(steamId)) { jsonError(res, 400, 'SteamID64 invalide.'); return; }
      const data = await steamRequest<OwnedGames>('/IPlayerService/GetOwnedGames/v1/', {
        steamid: steamId, include_appinfo: true, include_played_free_games: true,
      });
      res.status(200).json(data.response ?? { games: [], game_count: 0 });
      return;
    }

    if (action === 'schema') {
      const appId = Number(first(req.query.appId));
      if (!Number.isSafeInteger(appId) || appId <= 0) { jsonError(res, 400, 'AppID invalide.'); return; }
      const data = await steamRequest<Schema>('/ISteamUserStats/GetSchemaForGame/v2/', { appid: appId, l: 'french' });
      res.status(200).json(data.game?.availableGameStats?.achievements ?? []);
      return;
    }

    if (action === 'achievements') {
      const steamId = first(req.query.steamId);
      const appId = Number(first(req.query.appId));
      if (!isSteamId64(steamId) || !Number.isSafeInteger(appId) || appId <= 0) {
        jsonError(res, 400, 'SteamID64 ou AppID invalide.'); return;
      }
      const data = await steamRequest<PlayerAchievements>('/ISteamUserStats/GetPlayerAchievements/v1/', {
        steamid: steamId, appid: appId, l: 'french',
      });
      if (!data.playerstats?.success) {
        jsonError(res, 404, data.playerstats?.error || 'Les succès sont indisponibles pour ce profil ou ce jeu.');
        return;
      }
      res.status(200).json(data.playerstats.achievements ?? []);
      return;
    }

    jsonError(res, 400, 'Action inconnue. Actions : resolve, owned, schema, achievements.');
  } catch (error) {
    jsonError(res, 502, error instanceof Error ? error.message : 'Erreur Steam inconnue.');
  }
}
