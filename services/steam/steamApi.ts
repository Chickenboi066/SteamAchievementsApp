import { Platform } from 'react-native';
export interface SteamApiConfig { steamId: string; backendUrl?: string; }
export interface SteamOwnedGame { appid: number; name?: string; playtime_forever?: number; rtime_last_played?: number; img_icon_url?: string; }
export interface SteamAchievementSchema { name: string; defaultvalue?: number; displayName?: string; hidden?: number; description?: string; icon?: string; icongray?: string; }
export interface SteamPlayerAchievement { apiname: string; achieved: number; unlocktime: number; name?: string; description?: string; }\nexport interface CommunityAchievementData { apiname: string; isMissable: boolean; hint: string; chapter: string; }
export interface SteamPlayerSummary { steamid: string; personaname: string; avatarfull: string; profileurl: string; personastate: number; }
export class SteamApiError extends Error { constructor(message: string, public readonly status?: number) { super(message); this.name = 'SteamApiError'; } }
const PRODUCTION_BACKEND_URL = 'https://steam-achievements-ap.vercel.app';
function getBackendUrl(config?: SteamApiConfig): string {
 const configured=(config?.backendUrl||process.env.EXPO_PUBLIC_BACKEND_URL||'').trim();
 return (configured||(Platform.OS==='web'&&typeof window!=='undefined'?window.location.origin:PRODUCTION_BACKEND_URL)).replace(/\/$/,'');
}
async function request<T>(action:string,params:Record<string,string|number>={},config?:SteamApiConfig):Promise<T>{
 const url=new URL('/api/steam',getBackendUrl(config)); url.searchParams.set('action',action);
 Object.entries(params).forEach(([k,v])=>url.searchParams.set(k,String(v)));
 let response:Response; try{response=await fetch(url.toString(),{headers:{Accept:'application/json'}});}catch{throw new SteamApiError('Impossible de joindre le serveur Steam.');}
 const payload=await response.json() as T&{error?:string}; if(!response.ok)throw new SteamApiError(payload.error||`Erreur HTTP ${response.status}`,response.status); return payload;
}
export async function resolveSteamProfile(profile:string,backendUrl?:string):Promise<string>{return (await request<{steamId:string}>('resolve',{profile},{steamId:'',backendUrl})).steamId;}
export async function getOwnedGames(config:SteamApiConfig):Promise<SteamOwnedGame[]>{if(!/^\d{17}$/.test(config.steamId))throw new SteamApiError('SteamID64 invalide.');return (await request<{games?:SteamOwnedGame[]}>('owned',{steamId:config.steamId},config)).games??[];}
export async function getSchemaForGame(config:SteamApiConfig,appId:number):Promise<SteamAchievementSchema[]>{return request('schema',{appId},config);}\nexport async function getCommunityAchievementData(appId:number,backendUrl?:string):Promise<CommunityAchievementData[]>{const result=await request<{available:boolean;achievements:CommunityAchievementData[]}>('community',{appId},{steamId:'',backendUrl});return result.achievements??[];}
export async function getPlayerAchievements(config:SteamApiConfig,appId:number):Promise<SteamPlayerAchievement[]>{return request('achievements',{steamId:config.steamId,appId},config);}
export async function getPlayerSummary(steamId:string,backendUrl?:string):Promise<SteamPlayerSummary|null>{return (await request<{player?:SteamPlayerSummary}>('summary',{steamId},{steamId,backendUrl})).player??null;}
export async function testSteamConnection(config:SteamApiConfig):Promise<void>{await getOwnedGames(config);}