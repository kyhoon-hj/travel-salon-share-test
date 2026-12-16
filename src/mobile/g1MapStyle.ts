import {placeCategory,type StoryPlace} from './travelPlaces.ts';
import {FACILITY_KINDS, facilityCopy} from './visitorFacilities.ts';

export const G1_MAP_KINDS=['museum','pavilion','place','shop','event'] as const;
export type G1MapKind=typeof G1_MAP_KINDS[number];
export const MAP_MARKER_KINDS=[...G1_MAP_KINDS,...FACILITY_KINDS] as const;
export type MapMarkerKind=typeof MAP_MARKER_KINDS[number];
export const G1_MAP_LABELS:Record<G1MapKind,string>={museum:'문화·명소',pavilion:'전망·쉼터',place:'여행 장소',shop:'맛집·상점',event:'행사'};
export const MAP_MARKER_LABELS:Record<MapMarkerKind,string>={...facilityCopy.ko,...G1_MAP_LABELS};
export const G1_MODEL_MIN_ZOOM=13.2;
export const G1_MODEL_LIMIT=24;
export const PLACE_ORIGINS={salon:'여행샬롱 제공',traveler:'여행자 등록'} as const;
export type PlaceOrigin=keyof typeof PLACE_ORIGINS;
export function placeOrigin(place:StoryPlace):PlaceOrigin {
  return place.isUserCreated||place.business||place.communityObject||place.registeredMarker?'traveler':'salon';
}
export function placeStars(place:StoryPlace) {
  return place.communityObject?.level??place.registeredMarker?.markerGrowth?.level??0;
}
export function g1MapKind(place:StoryPlace):G1MapKind {
  if(place.business?.kind==='행사')return 'event';
  if(place.business||place.diningKind)return 'shop';
  if(place.communityObject)return ({landmark:'museum',food:'shop',special:'pavilion',event:'event'} as const)[place.communityObject.kind];
  if(place.registeredMarker?.registeredPlaceKind)return ({sight:'place',food:'shop',event:'event',festival:'event',other:'place'} as const)[place.registeredMarker.registeredPlaceKind];
  const category=placeCategory(place);
  if(category==='행사'||place.spotType==='festival'||place.category==='행사')return 'event';
  if(/맛집|음식|식당|시장|상점|카페/.test(place.category))return 'shop';
  if(['박물관·미술관','도서관','학교','과학·체험','고궁·유산'].includes(category))return 'museum';
  if(category==='절·사찰'||/전망대|타워|정자|누각/.test(place.name))return 'pavilion';
  return 'place';
}
export function mapMarkerKind(place:StoryPlace):MapMarkerKind {
  return place.visitorFacility?.kind??g1MapKind(place);
}
/** Screen-space spacing affects which models render, never their geographic coordinates. */
export function selectG1Models(places:StoryPlace[],project:(p:StoryPlace)=>{x:number;y:number},width:number,height:number,retained:ReadonlySet<string>=new Set()):StoryPlace[]{
  const candidates=places.filter(place=>!place.visitorFacility&&!place.registeredMarker&&!place.diningKind).map(place=>({place,point:project(place)})).filter(({place,point:p})=>{const keep=retained.has(place.id);return Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=(keep?-24:32)&&p.x<=width+(keep?24:-32)&&p.y>=(keep?20:85)&&p.y<=height+(keep?20:-25);});
  const score=(p:StoryPlace)=>p.communityObject?2000+p.communityObject.level*10:p.isFeatured?1000:p.catalogRank||50;
  candidates.sort((a,b)=>Number(retained.has(b.place.id))-Number(retained.has(a.place.id))||score(b.place)-score(a.place)||Math.hypot(a.point.x-width/2,a.point.y-height/2)-Math.hypot(b.point.x-width/2,b.point.y-height/2)||a.place.id.localeCompare(b.place.id));
  const chosen:typeof candidates=[];
  for(const c of candidates){if(chosen.every(p=>Math.abs(c.point.x-p.point.x)>88||Math.abs(c.point.y-p.point.y)>116))chosen.push(c);if(chosen.length===G1_MODEL_LIMIT)break;}
  return chosen.map(p=>p.place);
}
