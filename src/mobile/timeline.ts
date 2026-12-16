import { haversineDistanceKm } from '../utils/geo.ts';
import { validCoord, type Moment } from './types.ts';
export type TimelineLeg = { from:number; to:number; km:number; coordinates:[number,number][] };
export type TimelineData = { key:string; from:string; to:string; photos:Moment[]; legs:TimelineLeg[]; totalKm:number; missingGps:number; datedCount:number; unknownDate:number; days:number; timeZone:string; curated?:boolean };
export type TimelineControl = { cursor:number; follow:boolean; playing:boolean; overviewRequest?:number; onManualMove?:()=>void; onSeek?:(index:number)=>void };
export const TIMELINE_SPEEDS = [{label:'느리게',ms:3600},{label:'보통',ms:1800},{label:'빠르게',ms:650},{label:'아주 빠르게',ms:180}] as const;
const formatters = new Map<string,Intl.DateTimeFormat>();
export function photoDay(takenAt:string, timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const time=Date.parse(takenAt);if(!Number.isFinite(time))return '';
  if(!formatters.has(timeZone))formatters.set(timeZone,new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}));
  const parts=formatters.get(timeZone)!.formatToParts(time), part=(name:string)=>parts.find(p=>p.type===name)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export function timelineDays(photos:Moment[],zone=Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const days=new Map<string,{day:string; located:number; first:string; playable:boolean}>();
  const seen=new Set<string>();
  for(const photo of photos){
    if(seen.has(photo.id)) continue;
    seen.add(photo.id);
    const day=photoDay(photo.takenAt,zone);
    if(!day) continue;
    const info=days.get(day) ?? {day,located:0,first:'',playable:false};
    if(validCoord(photo.lat,photo.lng)){
      const key=photo.lat+','+photo.lng;
      info.located++;
      if(info.first && info.first!==key) info.playable=true;
      else info.first=key;
    }
    days.set(day,info);
  }
  return [...days.values()].sort((a,b)=>b.day.localeCompare(a.day));
}
export function parseDateQuestion(text:string):string|null {
  const match=text.match(/(\d{4})\s*(?:년|[-./])\s*(\d{1,2})\s*(?:월|[-./])\s*(\d{1,2})(?:\s*일)?/);
  if(!match)return null;
  const [,y,m,d]=match,date=new Date(Date.UTC(+y,+m-1,+d));
  if(date.getUTCFullYear()!==+y||date.getUTCMonth()!==+m-1||date.getUTCDate()!==+d)return null;
  return `${y}-${m.padStart(2,'0')}-${d.padStart(2,'0')}`;
}
export function shortRoute(a:[number,number], b:[number,number]):[number,number][] {
  const delta=((b[0]-a[0]+540)%360)-180;
  return [a,[a[0]+delta,b[1]]];
}
/** Gentle acceleration/deceleration at photo stops; no invented road geometry. */
export function routeProgress(amount:number) {
  const t=Math.min(1,Math.max(0,amount));return t*t*(3-2*t);
}
export function timelinePosition(data:TimelineData,index:number,amount:number,leg?:TimelineLeg):[number,number] {
  const p=data.photos[index],a:[number,number]=[p.lng!,p.lat!];
  if(!leg)return a;
  return legPosition(leg,routeProgress(amount));
}
export function legPosition(leg:TimelineLeg,t:number):[number,number] {
  const [a,b]=leg.coordinates;
  // Match the projected line rather than interpolating latitude on a Mercator map.
  const merc=(lat:number)=>Math.log(Math.tan(Math.PI/4+Math.max(-85,Math.min(85,lat))*Math.PI/360));
  const lat=(2*Math.atan(Math.exp(merc(a[1])+(merc(b[1])-merc(a[1]))*t))-Math.PI/2)*180/Math.PI;
  return [a[0]+(b[0]-a[0])*t,lat];
}
export function timelineLabel(takenAt:string,timeZone:string) {
  return new Intl.DateTimeFormat('ko-KR',{timeZone,month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(takenAt));
}
export function buildTimeline(items:Moment[],from:string,to:string,timeZone=Intl.DateTimeFormat().resolvedOptions().timeZone,curated=false):TimelineData {
  const seen=new Set<string>(), all=items.filter(p=>{if(seen.has(p.id))return false;seen.add(p.id);return true}).map(p=>({p,day:photoDay(p.takenAt,timeZone),time:Date.parse(p.takenAt)}));
  const dated=curated?all:from&&to&&from<=to?all.filter(p=>p.day&&p.day>=from&&p.day<=to).sort((a,b)=>a.time-b.time||a.p.id.localeCompare(b.p.id)):[];
  const photos:Moment[]=[],legs:TimelineLeg[]=[];
  for(const item of dated){
    if(!validCoord(item.p.lat,item.p.lng))continue;
    const index=photos.length;photos.push(item.p);
    if(index>0){const a=photos[index-1],b=item.p;legs.push({from:index-1,to:index,km:haversineDistanceKm(a.lat!,a.lng!,b.lat!,b.lng!),coordinates:shortRoute([a.lng!,a.lat!],[b.lng!,b.lat!])});}
  }
  return {key:`${from}/${to}/${photos.map(p=>`${p.id}:${p.lat},${p.lng}`).join('|')}`,from,to,photos,legs,totalKm:legs.reduce((sum,l)=>sum+l.km,0),missingGps:dated.length-photos.length,datedCount:dated.length,unknownDate:all.filter(p=>!p.day).length,days:new Set(dated.map(p=>p.day)).size,timeZone,...(curated?{curated:true}:{})};
}
export const formatDistance=(km:number)=>km<1?`${Math.round(km*1000).toLocaleString('ko-KR')}m`:`${km.toLocaleString('ko-KR',{maximumFractionDigits:1})}km`;
