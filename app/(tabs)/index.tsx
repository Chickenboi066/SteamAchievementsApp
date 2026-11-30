import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useRouter } from 'expo-router';
import HuntingHeatmap, { type CalendarCompletion } from '@/components/calendar/HuntingHeatmap';
import { getSteamLibrary } from '@/services/storage/steamLibraryStorage';
import { getAllCustomGameData, type CustomGameData } from '@/services/storage/customGameData';
import { getPlayerSummary, type SteamPlayerSummary } from '@/services/steam/steamApi';
import type { SyncedSteamGame } from '@/services/steam/steamService';

const COLORS = { bg:'#0D1410', card:'#16221B', border:'#23352A', green:'#3FB950', text:'#E6F0E8', muted:'#91A397', gold:'#E7B84B' };
const ID_KEY='steam-achievements-steamid';
async function readSteamId(){ return Platform.OS==='web' ? (typeof window!=='undefined'?window.localStorage.getItem(ID_KEY)??'':'') : await SecureStore.getItemAsync(ID_KEY)??''; }

export default function ShowcaseScreen(){
 const router=useRouter();
 const [games,setGames]=useState<SyncedSteamGame[]>([]);
 const [custom,setCustom]=useState<Record<string,CustomGameData>>({});
 const [completions,setCompletions]=useState<CalendarCompletion[]>([]);
 const [player,setPlayer]=useState<SteamPlayerSummary|null>(null);
 const [steamId,setSteamId]=useState('');
 const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;(async()=>{
  const [library,data,id]=await Promise.all([getSteamLibrary(),getAllCustomGameData(),readSteamId()]);
  if(!active)return; const all=library?.games??[];setGames(all);setCustom(data);setSteamId(id);
  const grouped=new Map<string,string[]>();(library?.completedGames??[]).forEach(g=>{const a=grouped.get(g.completionDate)??[];a.push(g.name);grouped.set(g.completionDate,a);});
  setCompletions(Array.from(grouped,([date,names])=>({date,games:names})));
  if(id){try{const summary=await getPlayerSummary(id);if(active)setPlayer(summary);}catch{/* profile summary is optional */}}
 })().catch(()=>undefined).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[]);
 const completed=useMemo(()=>games.filter(g=>g.totalAchievements>0&&g.unlockedAchievements===g.totalAchievements),[games]);
 const launched=useMemo(()=>games.filter(g=>g.unlockedAchievements>0||(g.playtime_forever??0)>0),[games]);
 const average=useMemo(()=>{const list=games.filter(g=>g.totalAchievements>0);return list.length?Math.round(list.reduce((s,g)=>s+g.unlockedAchievements/g.totalAchievements,0)/list.length*100):0;},[games]);
 const hours=useMemo(()=>Math.round(games.reduce((s,g)=>s+(g.playtime_forever??0),0)/60),[games]);
 const playing=useMemo(()=>games.filter(g=>(custom[String(g.appid)]?.status??'backlog')==='playing').slice(0,3),[games,custom]);
 const latest=useMemo(()=>[...(games.filter(g=>g.completionDate))].sort((a,b)=>(b.completionDate??'').localeCompare(a.completionDate??''))[0],[games]);
 if(loading)return <View style={styles.center}><ActivityIndicator color={COLORS.green}/><Text style={styles.muted}>Chargement du profil vitrine…</Text></View>;
 return <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
  <View style={styles.hero}>
   <View style={styles.heroTop}>
    {player?.avatarfull?<Image source={{uri:player.avatarfull}} style={styles.avatar}/>:<View style={styles.avatarFallback}><Text style={styles.avatarLetter}>♛</Text></View>}
    <View style={styles.identity}><Text style={styles.kicker}>STEAM HUNTER PROFILE</Text><Text style={styles.playerName}>{player?.personaname??(steamId?'Chasseur Steam':'Profil non connecté')}</Text><Text style={styles.online}>{player? (player.personastate>0?'● En ligne':'● Hors ligne'):'● En attente de connexion'}</Text></View>
   </View>
   <Text style={styles.heroQuote}>Chaque succès raconte une chasse. Chaque 100 % laisse une trace.</Text>
   <View style={styles.heroActions}><Pressable style={styles.primary} onPress={()=>router.push('/profile')}><Text style={styles.primaryText}>↻ Synchroniser</Text></Pressable><Pressable style={styles.secondary} onPress={()=>router.push('/calendar')}><Text style={styles.secondaryText}>Voir mon calendrier</Text></Pressable></View>
  </View>
  <View style={styles.statsGrid}>
   <Stat icon="♛" value={String(completed.length)} label="100 % / Platines" detail="Jeux terminés"/>
   <Stat icon="◉" value={average+'%'} label="Complétion globale" detail="Moyenne des succès"/>
   <Stat icon="🎮" value={String(launched.length)} label="Jeux lancés" detail="Avec activité"/>
   <Stat icon="◷" value={hours.toLocaleString('fr-CA')+' h'} label="Temps de jeu total" detail="Toutes sessions"/>
  </View>
  {latest&&<View style={styles.section}><Text style={styles.sectionTitle}>Dernier 100 % débloqué</Text><Pressable style={styles.lastCard} onPress={()=>router.push({pathname:'/game/[id]',params:{id:String(latest.appid)}})}><Image source={{uri:'https://cdn.akamai.steamstatic.com/steam/apps/'+latest.appid+'/header.jpg'}} style={styles.lastImage}/><View style={styles.lastOverlay}><Text style={styles.lastKicker}>NOUVELLE PLATINE</Text><Text style={styles.lastName}>{latest.name}</Text><Text style={styles.lastDate}>{new Date(latest.completionDate??'').toLocaleDateString('fr-CA')}</Text></View></Pressable></View>}
  <View style={styles.section}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>En ce moment</Text><Pressable onPress={()=>router.push('/games')}><Text style={styles.link}>Bibliothèque →</Text></Pressable></View>
   {playing.length===0?<Text style={styles.muted}>Aucune chasse en cours. Passe un jeu au statut « En cours » depuis sa fiche.</Text>:playing.map(g=>{const pct=g.totalAchievements?Math.round(g.unlockedAchievements/g.totalAchievements*100):0;return <Pressable key={g.appid} style={styles.playingRow} onPress={()=>router.push({pathname:'/game/[id]',params:{id:String(g.appid)}})}><Image source={{uri:'https://cdn.akamai.steamstatic.com/steam/apps/'+g.appid+'/capsule_184x69.jpg'}} style={styles.capsule}/><View style={styles.playingInfo}><Text style={styles.gameName}>{g.name}</Text><Text style={styles.mutedSmall}>{g.unlockedAchievements}/{g.totalAchievements} succès · {pct}%</Text><View style={styles.track}><View style={[styles.fill,{width:pct+'%'}]}/></View></View></Pressable>;})}
  </View>
  <View style={styles.section}><View style={styles.sectionHead}><Text style={styles.sectionTitle}>Calendrier annuel</Text><Pressable onPress={()=>router.push('/calendar')}><Text style={styles.link}>Tout voir →</Text></Pressable></View><HuntingHeatmap completions={completions}/></View>
 </ScrollView>;
}
function Stat({icon,value,label,detail}:{icon:string;value:string;label:string;detail:string}){return <View style={styles.stat}><Text style={styles.statIcon}>{icon}</Text><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text><Text style={styles.mutedSmall}>{detail}</Text></View>;}
const styles=StyleSheet.create({
 screen:{flex:1,backgroundColor:COLORS.bg},content:{padding:18,paddingBottom:44,gap:22,width:'100%',maxWidth:1100,alignSelf:'center'},
 center:{flex:1,backgroundColor:COLORS.bg,justifyContent:'center',alignItems:'center',gap:10},muted:{color:COLORS.muted,fontSize:12,lineHeight:18},mutedSmall:{color:COLORS.muted,fontSize:10},
 hero:{backgroundColor:COLORS.card,borderWidth:1,borderColor:COLORS.border,borderRadius:18,padding:20,gap:15},
 heroTop:{flexDirection:'row',alignItems:'center',gap:15},avatar:{width:76,height:76,borderRadius:16,borderWidth:2,borderColor:COLORS.green},avatarFallback:{width:76,height:76,borderRadius:16,backgroundColor:'#203429',alignItems:'center',justifyContent:'center'},avatarLetter:{fontSize:36,color:COLORS.gold},
 identity:{flex:1,gap:4},kicker:{fontSize:9,letterSpacing:2,color:COLORS.green,fontWeight:'900'},playerName:{color:COLORS.text,fontSize:25,fontWeight:'900'},online:{color:COLORS.green,fontSize:11,fontWeight:'700'},heroQuote:{color:COLORS.muted,fontSize:12,fontStyle:'italic'},
 heroActions:{flexDirection:'row',flexWrap:'wrap',gap:9},primary:{backgroundColor:COLORS.green,paddingVertical:11,paddingHorizontal:16,borderRadius:9},primaryText:{color:COLORS.bg,fontWeight:'900',fontSize:12},secondary:{borderWidth:1,borderColor:COLORS.border,paddingVertical:11,paddingHorizontal:16,borderRadius:9},secondaryText:{color:COLORS.text,fontWeight:'700',fontSize:12},
 statsGrid:{flexDirection:'row',flexWrap:'wrap',gap:10},stat:{flexBasis:'47%',flexGrow:1,minWidth:145,backgroundColor:COLORS.card,borderWidth:1,borderColor:COLORS.border,borderRadius:14,padding:15,gap:4},statIcon:{fontSize:17,color:COLORS.gold},statValue:{color:COLORS.green,fontSize:28,fontWeight:'900'},statLabel:{color:COLORS.text,fontSize:12,fontWeight:'800'},
 section:{gap:12},sectionHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},sectionTitle:{color:COLORS.text,fontSize:19,fontWeight:'900'},link:{color:COLORS.green,fontSize:11,fontWeight:'800'},
 lastCard:{height:190,borderRadius:14,overflow:'hidden',backgroundColor:COLORS.card,justifyContent:'flex-end'},lastImage:{...StyleSheet.absoluteFillObject,width:'100%',height:'100%',resizeMode:'cover'},lastOverlay:{backgroundColor:'rgba(5,12,8,0.78)',padding:16,gap:4},lastKicker:{color:COLORS.green,fontSize:9,fontWeight:'900',letterSpacing:1.5},lastName:{color:'#fff',fontSize:20,fontWeight:'900'},lastDate:{color:'#C2D0C5',fontSize:11},
 playingRow:{flexDirection:'row',alignItems:'center',gap:12,backgroundColor:COLORS.card,borderWidth:1,borderColor:COLORS.border,borderRadius:11,padding:10},capsule:{width:112,height:43,borderRadius:6},playingInfo:{flex:1,gap:4},gameName:{color:COLORS.text,fontSize:13,fontWeight:'800'},track:{height:5,backgroundColor:COLORS.border,borderRadius:4,overflow:'hidden'},fill:{height:5,backgroundColor:COLORS.green}
});