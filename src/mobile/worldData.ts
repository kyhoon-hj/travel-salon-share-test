import type { FeatureCollection, Polygon } from 'geojson';

export type Bounds = [number, number, number, number];
export type Position = [number, number];
export type RoutePoint = {position:Position; label:string};
export type CourseDirections = {backLabel:string; origin?:RoutePoint};
export type WorldKind = 'weather' | 'marine' | 'transit' | 'hazards' | 'daylight' | 'directions';
export type WorldItem = { id:string; name:string; lng:number; lat:number; kind:string; at:string; timeKind?:'retrieved'; detail:string; heading?:number; url?:string };
export type WorldResult = { items:WorldItem[]; at:string; source:string; sourceUrl:string; sourceDate?:string; license?:string; licenseUrl?:string; message:string; truncated?:boolean; partial?:boolean };
export type WeatherCell = { lng:number; lat:number; temperature:(number|null)[]; wind:(number|null)[]; direction:(number|null)[]; rain:(number|null)[]; cloud:(number|null)[]; rainText?:(string|null)[]; rainChance?:(number|null)[] };
export type WeatherGrid = { bounds:Bounds; times:string[]; cells:WeatherCell[]; at:string; source:string; sourceUrl:string; development:boolean; cloudUnit?:'sky'; issuedAt?:string; license?:string; licenseUrl?:string; notice?:string };
export type KoreaCloudFrames = { frames:{id:string;at:string}[]; source:string; sourceUrl:string };
export type RouteMode = 'auto' | 'pedestrian' | 'bicycle';
export type RouteOptions = { tolls:boolean; highways:boolean; ferries:boolean };
export type RouteResult = { coordinates:Position[]; distance:number; duration:number; steps:{text:string; distance:number; location:Position}[]; warnings:string[]; source:string; development:boolean };
export type WorldConfig = { development:boolean; weather:boolean; kmaForecast?:boolean; kmaSatellite?:boolean; directions:boolean; routingConfigured?:boolean; routingDomesticOnly?:boolean; seoulBus:boolean; tagoBus?:boolean; seoulSubway?:boolean; globalAis:boolean };

export function validPosition(p:unknown):p is Position {
  return Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=180&&Math.abs(p[1])<=85;
}
export function parseBounds(value:unknown):Bounds|null {
  if(typeof value!=='string'||!value.trim())return null;
  const pieces=value.split(',');if(pieces.length!==4||pieces.some(s=>!s.trim()))return null;
  const b=pieces.map(Number) as Bounds;
  return b.every(Number.isFinite)&&b[0]>=-180&&b[2]<=180&&b[0]<b[2]&&b[1]>=-85&&b[3]<=85&&b[1]<b[3]?b:null;
}
export function inBounds(lng:number,lat:number,b:Bounds){return Number.isFinite(lng)&&Number.isFinite(lat)&&lng>=b[0]&&lng<=b[2]&&lat>=b[1]&&lat<=b[3];}
export function freshTime(value:unknown,now=Date.now(),age=15*60000){const t=typeof value==='number'?value:Date.parse(String(value));return Number.isFinite(t)&&t<=now+60000&&t>=now-age;}
export function wrapLongitude(lng:number){return ((lng+180)%360+360)%360-180;}

// Low-cost solar position for a visual day/night layer; not an astronomical ephemeris.
export function sunPosition(time:number):Position {
  const d=new Date(time), start=Date.UTC(d.getUTCFullYear(),0,1), day=(time-start)/86400000+1;
  const hour=d.getUTCHours()+d.getUTCMinutes()/60+d.getUTCSeconds()/3600;
  const yearDays=(Date.UTC(d.getUTCFullYear()+1,0,1)-start)/86400000;
  const g=2*Math.PI/yearDays*(day-1);
  const eq=229.18*(.000075+.001868*Math.cos(g)-.032077*Math.sin(g)-.014615*Math.cos(2*g)-.040849*Math.sin(2*g));
  const dec=.006918-.399912*Math.cos(g)+.070257*Math.sin(g)-.006758*Math.cos(2*g)+.000907*Math.sin(2*g)-.002697*Math.cos(3*g)+.00148*Math.sin(3*g);
  return [wrapLongitude(180-hour*15-eq/4),dec*180/Math.PI];
}
export function nightGeoJSON(time:number):FeatureCollection<Polygon> {
  const [lng,latitude]=sunPosition(time),dec=(Math.abs(latitude)<.00001?.00001:latitude)*Math.PI/180;
  const pole=dec>0?-89.99:89.99,ring:Position[]=[[-180,pole]];
  for(let x=-180;x<=180;x++)ring.push([x,Math.atan(-Math.cos((x-lng)*Math.PI/180)/Math.tan(dec))*180/Math.PI]);
  ring.push([180,pole],[-180,pole]);
  return {type:'FeatureCollection',features:[{type:'Feature',properties:{},geometry:{type:'Polygon',coordinates:[ring]}}]};
}

// Geographic reference corridors only: these are not navigable sailing directions or vessel tracks.
export const SEA_CORRIDORS:{name:string; coordinates:Position[]}[] = [
  {name:'부산–대한해협–후쿠오카 · 참고 항로',coordinates:[[129.04,35.1],[129.5,34.6],[130,34.2],[130.4,33.65]]},
  {name:'동아시아–싱가포르 · 참고 항로',coordinates:[[121.7,30.8],[123,29],[123,25],[121,21],[115,14],[110,8],[104.4,1.2]]},
  {name:'말라카–인도양–수에즈 · 참고 항로',coordinates:[[104.4,1.2],[103.5,1],[100.5,3.6],[96,6],[80,5],[65,11],[51,12],[43.3,12.6],[38,20],[34.6,27.6],[32.5,29.8],[32.35,31.3]]},
  {name:'북대서양 · 참고 항로',coordinates:[[-74,40.5],[-70,40],[-50,43],[-30,48],[-10,49],[-5,49.5],[2,51],[4.1,52]]},
  {name:'헬싱키–탈린 · 참고 항로',coordinates:[[24.95,60.15],[24.8,59.9],[24.76,59.47]]},
];

export function decodePolyline(encoded:string,precision=6):Position[]{
  if(typeof encoded!=='string'||encoded.length>1_000_000)throw Error('잘못된 경로 응답이에요.');
  const out:Position[]=[];let index=0,lat=0,lng=0;
  const read=()=>{let result=0,shift=0,b=0;do{if(index>=encoded.length||shift>30)throw Error('잘못된 경로 응답이에요.');b=encoded.charCodeAt(index++)-63;if(b<0||b>63)throw Error('잘못된 경로 응답이에요.');result|=(b&31)<<shift;shift+=5;}while(b>=32);return result&1?~(result>>1):result>>1;};
  while(index<encoded.length){lat+=read();lng+=read();const p:Position=[lng/10**precision,lat/10**precision];if(!validPosition(p))throw Error('잘못된 경로 좌표예요.');out.push(p);}
  return out;
}
