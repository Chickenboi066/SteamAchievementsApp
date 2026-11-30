import {
  getOwnedGames,
  getPlayerAchievements,
  getCommunityAchievementData,
  getSchemaForGame,
  type SteamApiConfig,
  type SteamOwnedGame,
  type SteamPlayerAchievement,
  type SteamAchievementSchema,
} from './steamApi';

export interface SyncedSteamGame extends SteamOwnedGame {
  achievements: SteamPlayerAchievement[];
  achievementSchema: SteamAchievementSchema[];
  unlockedAchievements: number;
  totalAchievements: number;
  completionDate?: string;
  rtime_last_played?: number;
  communityAchievements?: Array<{ apiname: string; isMissable: boolean; hint: string; chapter: string }>;
}

export type AutomaticGameStatus = 'playing' | 'backlog' | 'completed' | 'abandoned';

export const ABANDONED_AFTER_DAYS = 30;

export function getAutomaticGameStatus(game: SyncedSteamGame, now = Date.now()): AutomaticGameStatus {
  if (game.totalAchievements > 0 && game.unlockedAchievements === game.totalAchievements) return 'completed';
  const lastPlayed = Number(game.rtime_last_played ?? 0);
  if (lastPlayed > 0) {
    const inactiveDays = (now - lastPlayed * 1000) / (24 * 60 * 60 * 1000);
    return inactiveDays > ABANDONED_AFTER_DAYS ? 'abandoned' : 'playing';
  }
  return (game.playtime_forever ?? 0) > 0 ? 'playing' : 'backlog';
}

export interface CompletedSteamGame {
  appId: number;
  name: string;
  totalAchievements: number;
  unlockedAchievements: number;
  lastAchievementUnlock: string;
  completionDate: string;
  achievements: SteamPlayerAchievement[];
}

export interface SteamLibrarySyncResult {
  games: SyncedSteamGame[];
  completedGames: CompletedSteamGame[];
  failedGames: Array<{ appId: number; name: string; error: string }>;
  syncedAt: string;
}

function getLastUnlock(achievements: SteamPlayerAchievement[]): number {
  return achievements.reduce((latest, achievement) => {
    if (achievement.achieved !== 1 || !achievement.unlocktime) return latest;
    return Math.max(latest, achievement.unlocktime);
  }, 0);
}

export async function syncSteamLibrary(
  config: SteamApiConfig,
  onProgress?: (completed: number, total: number, currentGame?: string) => void,
): Promise<SteamLibrarySyncResult> {
  const ownedGames = await getOwnedGames(config);
  const games: SyncedSteamGame[] = [];
  const completedGames: CompletedSteamGame[] = [];
  const failedGames: SteamLibrarySyncResult['failedGames'] = [];

  for (let index = 0; index < ownedGames.length; index += 1) {
    const ownedGame = ownedGames[index];
    const name = ownedGame.name || `App ${ownedGame.appid}`;
    onProgress?.(index, ownedGames.length, name);

    try {
      const [schema, playerAchievements, communityAchievements] = await Promise.all([
        getSchemaForGame(config, ownedGame.appid),
        getPlayerAchievements(config, ownedGame.appid),
        getCommunityAchievementData(ownedGame.appid, config.backendUrl).catch(() => []),
      ]);

      const unlockedNames = new Set(
        playerAchievements
          .filter((achievement) => achievement.achieved === 1)
          .map((achievement) => achievement.apiname),
      );
      const unlockedCount = schema.filter((achievement) => unlockedNames.has(achievement.name)).length;

      let completionDate: string | undefined;
      if (schema.length > 0 && unlockedCount === schema.length) {
        const lastUnlock = getLastUnlock(playerAchievements);
        if (lastUnlock > 0) {
          completionDate = new Date(lastUnlock * 1000).toISOString();
          completedGames.push({
            appId: ownedGame.appid,
            name,
            totalAchievements: schema.length,
            unlockedAchievements: unlockedCount,
            lastAchievementUnlock: completionDate,
            completionDate: completionDate.slice(0, 10),
            achievements: playerAchievements,
          });
        }
      }

      games.push({
        ...ownedGame,
        name,
        achievements: playerAchievements,
        achievementSchema: schema,
        unlockedAchievements: unlockedCount,
        totalAchievements: schema.length,
        completionDate,
        communityAchievements,
      });
    } catch (error) {
      failedGames.push({
        appId: ownedGame.appid,
        name,
        error: error instanceof Error ? error.message : 'Erreur inconnue',
      });
      games.push({
        ...ownedGame,
        name,
        achievements: [],
        achievementSchema: [],
        unlockedAchievements: 0,
        totalAchievements: 0,
        communityAchievements: [],
      });
    }

    onProgress?.(index + 1, ownedGames.length, name);
  }

  return {
    games,
    completedGames: completedGames.sort((a, b) =>
      b.lastAchievementUnlock.localeCompare(a.lastAchievementUnlock),
    ),
    failedGames,
    syncedAt: new Date().toISOString(),
  };
}
