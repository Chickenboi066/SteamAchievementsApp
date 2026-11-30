import {
  getOwnedGames,
  getPlayerAchievements,
  getSchemaForGame,
  type SteamApiConfig,
  type SteamOwnedGame,
  type SteamPlayerAchievement,
} from './steamApi';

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
  games: SteamOwnedGame[];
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

/**
 * Loads the owned games and checks each game's achievement schema against
 * the player's unlocked achievements. Games without a public/available
 * achievement schema are not considered 100% complete.
 */
export async function syncSteamLibrary(
  config: SteamApiConfig,
  onProgress?: (completed: number, total: number, currentGame?: string) => void,
): Promise<SteamLibrarySyncResult> {
  const games = await getOwnedGames(config);
  const completedGames: CompletedSteamGame[] = [];
  const failedGames: SteamLibrarySyncResult['failedGames'] = [];

  for (let index = 0; index < games.length; index += 1) {
    const game = games[index];
    const gameName = game.name || `App ${game.appid}`;
    onProgress?.(index, games.length, gameName);

    try {
      const [schema, playerAchievements] = await Promise.all([
        getSchemaForGame(config, game.appid),
        getPlayerAchievements(config, game.appid),
      ]);

      if (schema.length === 0) continue;

      const unlockedNames = new Set(
        playerAchievements
          .filter((achievement) => achievement.achieved === 1)
          .map((achievement) => achievement.apiname),
      );
      const unlockedCount = schema.filter((achievement) => unlockedNames.has(achievement.name)).length;
      if (unlockedCount !== schema.length) continue;

      const lastUnlock = getLastUnlock(playerAchievements);
      if (lastUnlock === 0) continue;

      const completionDate = new Date(lastUnlock * 1000).toISOString();
      completedGames.push({
        appId: game.appid,
        name: gameName,
        totalAchievements: schema.length,
        unlockedAchievements: unlockedCount,
        lastAchievementUnlock: completionDate,
        completionDate: completionDate.slice(0, 10),
        achievements: playerAchievements,
      });
    } catch (error) {
      failedGames.push({
        appId: game.appid,
        name: gameName,
        error: error instanceof Error ? error.message : 'Erreur inconnue',
      });
    }

    onProgress?.(index + 1, games.length, gameName);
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
