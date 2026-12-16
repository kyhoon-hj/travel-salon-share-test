import type { Express, Request } from 'express';
import { readFileSync } from 'node:fs';
import { matchesPlaceCategory, type StoryPlace } from '../src/mobile/travelPlaces.ts';
import type { MapBounds, TourismResult, TourismScope } from '../src/mobile/tourismTypes.ts';
import {isFacilityKind, isTravelSafetyFacility} from '../src/mobile/visitorFacilities.ts';
import {haversineDistanceKm} from '../src/utils/geo.ts';
import { canonicalProvince, addressRegion } from './tourism-normalize.ts';
import {getPlacePhoto} from './place-photos.ts';
import {overseasHighlights} from './overseas-highlights.ts';
import {isPlaceTheme,matchesExploreQuery,matchesPlaceTheme} from '../src/mobile/placeThemes.ts';
import {placeOrigin} from '../src/mobile/g1MapStyle.ts';
import {travelerKey} from './moderation.ts';
import type {DiningCatalog} from './dining-catalog.ts';
import {interpretMapSearch,mapSearchConditions,matchesMapSearchIntent,resolveMapSearchScope,type MapSearchIntent} from '../src/mobile/mapSearch.ts';
import {translateFields,TranslationBusy} from './content-translation.ts';
import {isContentLanguage} from '../src/mobile/contentTranslation.ts';
import {businessDetailText} from '../src/mobile/businessTypes.ts';
const snapshot:StoryPlace[] = JSON.parse(readFileSync(new URL('./data/tourism-places.json',import.meta.url),'utf8'));
const imported = [...snapshot, ...overseasHighlights];
const facilities: StoryPlace[] = JSON.parse(readFileSync(new URL('./data/visitor-facilities.json',import.meta.url),'utf8'));
const publicOffices: StoryPlace[] = JSON.parse(readFileSync(new URL('./data/public-offices.json',import.meta.url),'utf8'));
const travelSafetyFacilities: StoryPlace[] = JSON.parse(readFileSync(new URL('./data/travel-safety-facilities.json',import.meta.url),'utf8'));
const manifest = JSON.parse(readFileSync(new URL('./data/tourism-manifest.json',import.meta.url),'utf8'));
const allFacilities=[...facilities,...publicOffices,...travelSafetyFacilities];
const byId = new Map([...imported,...allFacilities].map(p=>[p.id,p]));
export const getTourismPlace = (id: string) => byId.get(id);
export function parseTourismScope(query: Request['query']): TourismScope {
  const get=(key:string)=>typeof query[key]==='string'?String(query[key]).trim().slice(0,120):'';
  const area=get('area')||'domestic';if(!['all','domestic','overseas'].includes(area))throw Error('지역 범위를 확인해 주세요.');
  const requestedFacility=get('facility');
  const facility=requestedFacility==='exclude'||requestedFacility==='include'||isFacilityKind(requestedFacility)?requestedFacility:undefined;
  if(requestedFacility&&!facility)throw Error('시설 종류를 확인해 주세요.');
  let bbox:MapBounds|undefined;
  if(get('bbox')) {
    const values=get('bbox').split(',').map(Number);
    if(values.length!==4||!values.every(Number.isFinite)||Math.abs(values[0])>180||Math.abs(values[2])>180||values[1]<-90||values[3]>90||values[1]>values[3]) throw Error('지도 범위를 확인해 주세요.');
    bbox=values as MapBounds;
  }
  const theme=get('theme');
  if(theme&&!isPlaceTheme(theme))throw Error('여행 테마를 확인해 주세요.');
  const natural=!isFacilityKind(facility??'')&&get('natural')==='1'?'1':undefined;
  const explore=!isFacilityKind(facility??'')&&(get('explore')==='1'||!!theme||!!natural)?'1':undefined;
  const requestedOrigin=get('origin');
  const origin=requestedOrigin==='salon'||requestedOrigin==='traveler'?requestedOrigin:undefined;
  if(requestedOrigin&&!origin)throw Error('장소 출처를 확인해 주세요.');
  return {area:area as TourismScope['area'],country:get('country'),province:get('province'),district:get('district'),neighborhood:get('neighborhood'),query:get('query'),category:get('category')||'전체',facility,bbox,explore,natural,origin:explore?origin:undefined,bookable:get('bookable')==='1'?'1':undefined,evidenceOnly:natural&&get('evidenceOnly')==='1'?'1':undefined,...(theme&&isPlaceTheme(theme)?{theme}:{})};
}
export function insideBounds(place: StoryPlace,bounds:MapBounds) {
  const [west,south,east,north]=bounds;
  return place.lat>=south&&place.lat<=north&&(west<=east?place.lng>=west&&place.lng<=east:place.lng>=west||place.lng<=east);
}
function matchesQuery(place:StoryPlace,query:string){
  if(!query)return true;
  const text=`${place.name} ${place.country} ${place.province} ${place.cityName} ${place.address||''} ${place.aliases?.join(' ')||''} ${place.photoSpot?'사진 명소 사진명소':''}`;
  if(place.visitorFacility){
    const normalize=(value:string)=>value.normalize('NFKC').toLocaleLowerCase().replace(/\s+/g,'');
    return normalize(text).includes(normalize(query));
  }
  return text.toLocaleLowerCase().includes(query.toLocaleLowerCase());
}
export function matchesTourism(place:StoryPlace,scope:TourismScope) {
  const country=place.country||'대한민국';
  return !(scope.area==='domestic'&&country!=='대한민국')&&!(scope.area==='overseas'&&country==='대한민국')
    &&(!scope.bookable||place.business?.requestMode==='book')
    &&(!scope.facility||scope.facility==='include'||(scope.facility==='exclude'?!place.visitorFacility:place.visitorFacility?.kind===scope.facility))
    &&(!scope.country||country===scope.country)&&(!scope.province||place.province===scope.province)
    &&(!scope.district||place.district===scope.district)&&(!scope.neighborhood||place.neighborhood===scope.neighborhood)
    &&matchesPlaceCategory(place,scope.category)&&(!scope.bbox||insideBounds(place,scope.bbox))&&(!scope.origin||placeOrigin(place)===scope.origin)
    &&(!scope.theme||matchesPlaceTheme(place,scope.theme))
    &&(scope.explore?matchesExploreQuery(place,scope.query):matchesQuery(place,scope.query));
}
export function tourismBounds(places:StoryPlace[]):MapBounds|null {
  if(!places.length)return null;
  return places.reduce<MapBounds>((b,p)=>[Math.min(b[0],p.lng),Math.min(b[1],p.lat),Math.max(b[2],p.lng),Math.max(b[3],p.lat)],[180,90,-180,-90]);
}
function options(places:StoryPlace[],key:'country'|'province'|'district'|'neighborhood') {
  const counts=new Map<string,number>();for(const p of places){const name=p[key];if(name)counts.set(name,(counts.get(name)||0)+1);}
  return [...counts].map(([name,count])=>({name,count})).sort((a,b)=>a.name.localeCompare(b.name,'ko'));
}
export function mergedTourismPlaces(base:StoryPlace[]) {
  const originals=base.map(p=>{
    if((p.country||'대한민국')!=='대한민국')return {...p,district:p.district||p.cityName};
    const province=canonicalProvince(p.province)||p.province;
    const address=p.address||(canonicalProvince(p.cityName.split(' ')[0])?p.cityName:`${province} ${p.cityName}`);
    const parsed=addressRegion(address);
    const match=imported.find(i=>i.name.replace(/[\s()·]/g,'')===p.name.replace(/[\s()·]/g,'')&&Math.abs(i.lat-p.lat)<.002&&Math.abs(i.lng-p.lng)<.002);
    return {...p,country:'대한민국',province,district:match?.district||p.district||parsed.district,neighborhood:match?.neighborhood||p.neighborhood||parsed.neighborhood};
  });
  // Keep original landmark IDs/models and their attached community posts.
  const duplicate=(p:StoryPlace)=>originals.some(o=>o.name.replace(/[\s()·]/g,'')===p.name.replace(/[\s()·]/g,'')&&Math.abs(o.lat-p.lat)<.002&&Math.abs(o.lng-p.lng)<.002);
  return [...originals,...imported.filter(p=>!duplicate(p))].sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id));
}
const normalizedPlaceName=(value:string)=>value.normalize('NFKC').toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,'');

function directFacilityMatches(places:StoryPlace[],scope:TourismScope,intent?:MapSearchIntent) {
  if(!intent||scope.theme||scope.bookable||scope.origin==='traveler'||scope.category!=='전체'||intent.nearby||intent.region||intent.family||intent.preferences.length)return [];
  const name=normalizedPlaceName(scope.query);
  if(name.length<3)return [];
  const withinScope={...scope,query:''};
  const preferredKind=name.endsWith('공항')?'airport':name.endsWith('터미널')?'terminal':name.endsWith('역')?'rail':null;
  const matches=places.flatMap(place=>{
    const kind=place.visitorFacility?.kind;
    if(!kind)return [];
    const official=normalizedPlaceName(place.name);
    const exact=official===name;
    const shortAirport=kind==='airport'&&official.replace(/국제공항$/,'공항')===name;
    if(!exact&&!shortAirport&&!place.aliases?.some(alias=>normalizedPlaceName(alias)===name))return [];
    if(!matchesTourism(place,withinScope))return [];
    return [{place,rank:(kind===preferredKind?2:0)+(exact?1:0)}];
  });
  return matches.sort((a,b)=>b.rank-a.rank||compareImportance(a.place,b.place)).map(({place})=>place);
}

export function queryTourism(places:StoryPlace[],scope:TourismScope,offset=0,limit=60,intent?:MapSearchIntent):TourismResult {
  const terms=scope.query.toLowerCase();
  const relevance=(p:StoryPlace)=>terms?(p.name.toLowerCase()===terms?2:p.name.toLowerCase().includes(terms)?1:0):0;
  const evidence=new Map<string,string[]>();
  const exact=directFacilityMatches(places,scope,intent);
  const hasConditions=!!intent?.preferences.length;
  let conditionMatches=0;
  const found=exact.length?exact:places.filter(place=>{
    if(!matchesTourism(place,scope)||intent&&!matchesMapSearchIntent(place,intent,scope.theme))return false;
    if(!intent?.preferences.length)return true;
    const condition=mapSearchConditions(place,intent);
    if(condition.mismatch)return false;
    const matchesAll=condition.matched.length===intent.preferences.length;
    if(matchesAll)conditionMatches++;
    if(scope.evidenceOnly&&!matchesAll)return false;
    if(condition.matched.length)evidence.set(place.id,condition.matched);
    return true;
  });
  if(!exact.length){
    found.sort(scope.explore?(a,b)=>(evidence.get(b.id)?.length??0)-(evidence.get(a.id)?.length??0)||relevance(b)-relevance(a)||compareImportance(a,b):compareImportance);
  }
  const markerLimit=600;
  // Spread capped overview pins across the geographic range instead of the first names.
  const extent=tourismBounds(found);
  const markers=(scope.explore&&found.length<=markerLimit?found:sampleTourism(found,markerLimit,scope.bbox||extent||undefined)).map(lightMarker);
  const originCounts=scope.explore?found.reduce((counts,p)=>{counts[placeOrigin(p)]++;return counts;},{salon:0,traveler:0}):undefined;
  const items=found.slice(offset,offset+limit);
  const searchEvidence=evidence.size?Object.fromEntries(items.flatMap(p=>evidence.has(p.id)?[[p.id,evidence.get(p.id)!]]:[])):undefined;
  return {items,markers,total:found.length,offset,hasMore:offset+limit<found.length,markerLimit,bounds:extent,originCounts,searchEvidence,
    ...(hasConditions?{conditionMatches}:{}),...(exact.length?{exactFacility:true as const}:{})};
}
export function compareImportance(a:StoryPlace,b:StoryPlace){
  const score=(p:StoryPlace)=>p.isFeatured?1000:(p.communityObject||p.registeredMarker?360+(p.communityObject?.level??p.registeredMarker?.markerGrowth?.level??0)*10:p.catalogRank??(p.catalog?10:80));
  return score(b)-score(a)||a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id);
}
export function lightMarker(p:StoryPlace):StoryPlace {
  if(!p.catalog)return p;
  const facility=p.visitorFacility;
  return{id:p.id,name:p.name,country:p.country,province:p.province,cityId:p.cityId,cityName:p.cityName,lat:p.lat,lng:p.lng,category:p.category,catalogCategory:p.catalogCategory,catalog:true,catalogRank:p.catalogRank,...(p.diningKind?{diningKind:p.diningKind}:{}),...(p.photoSpot?{photoSpot:true}:{}),...(facility?{visitorFacility:{kind:facility.kind,...(facility.emergencyCare?{emergencyCare:true as const}:{})}}:{}),isFeatured:p.isFeatured,specialtyMaterial:p.specialtyMaterial,description:''};
}
export function sampleTourism(places:StoryPlace[],limit:number,bounds:MapBounds=[-180,-90,180,90]){
  const ranked=[...places].sort(compareImportance);if(ranked.length<=limit)return ranked;
  const width=bounds[2]>=bounds[0]?bounds[2]-bounds[0]:360-bounds[0]+bounds[2],height=bounds[3]-bounds[1];
  const buckets=new Map<string,StoryPlace[]>();
  const selected=ranked.slice(0,Math.min(60,Math.floor(limit/5))),ids=new Set(selected.map(p=>p.id));
  for(const p of ranked){if(ids.has(p.id))continue;const x=((p.lng-bounds[0]+360)%360)/Math.max(.00001,width),y=(p.lat-bounds[1])/Math.max(.00001,height),key=`${Math.min(19,Math.floor(x*20))},${Math.min(13,Math.floor(y*14))}`;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key)!.push(p);}
  for(let round=0;selected.length<limit;round++){let added=0;for(const bucket of buckets.values()){const p=bucket[round];if(p){selected.push(p);added++;if(selected.length===limit)break;}}if(!added)break;}
  return selected;
}
export function mountTourism(app:Express,getBase:()=>StoryPlace[],getShared?:(viewer:string,bounds?:MapBounds)=>StoryPlace[],dining?:DiningCatalog,getCovers?:(ids:string[])=>Map<string,string>) {
  // Imported data is a local snapshot. No per-visitor public API requests or new watchers.
  let cached:StoryPlace[]=[];let signature='';
  const catalog=()=>{const base=getBase(),next=JSON.stringify(base);if(signature!==next){cached=mergedTourismPlaces(base);signature=next;}return cached;};
  function candidatesFor(scope:TourismScope){
    if(scope.facility==='include'||(scope.natural&&scope.query&&!scope.theme&&!scope.facility))return [...catalog(),...allFacilities];
    return isFacilityKind(scope.facility??'')?allFacilities:catalog();
  }
  const lookup=(id:string)=>getTourismPlace(id)||dining?.find(id)||getBase().find(p=>p.id===id);
  app.get('/api/v2/tourism/regions',(req,res)=>{
    try {
      const scope=parseTourismScope(req.query),all=candidatesFor(scope);
      const area=all.filter(p=>matchesTourism(p,{...scope,country:'',province:'',district:'',neighborhood:'',category:'전체',query:'',bbox:undefined,theme:undefined,bookable:undefined}));
      const country=area.filter(p=>!scope.country||p.country===scope.country),province=country.filter(p=>!scope.province||p.province===scope.province);
      const district=province.filter(p=>!scope.district||p.district===scope.district);
      const korean=scope.area==='domestic'||scope.country==='대한민국';
      res.set('Cache-Control','private, max-age=0, must-revalidate').json({countries:options(area,'country'),provinces:options(country,'province'),districts:(korean?scope.province:scope.country)?options(province,'district'):[],neighborhoods:scope.district?options(district,'neighborhood'):[],total:all.length,domestic:all.filter(p=>p.country==='대한민국').length,overseas:all.filter(p=>p.country!=='대한민국').length,importedAt:manifest.importedAt});
    } catch(error){res.status(400).json({error:(error as Error).message});}
  });
  app.get('/api/v2/tourism/places',(req,res)=>{
    try {
      const requested=parseTourismScope(req.query),offset=Math.max(0,Math.min(1000000,Math.trunc(Number(req.query.offset)||0)));
      const intent=requested.natural?interpretMapSearch(requested.query):undefined;
      const scope=intent?resolveMapSearchScope(requested,intent):requested;
      const useCafeVisitInfo=!!intent?.preferences.length&&!scope.bookable&&scope.origin!=='traveler';
      const catalogCandidates=candidatesFor(scope);
      const base=useCafeVisitInfo&&dining?.cafesWithVisitInfo.length?[...catalogCandidates,...dining.cafesWithVisitInfo]:catalogCandidates;
      const candidates=scope.explore&&!scope.bookable&&scope.origin!=='salon'&&getShared?[...base,...getShared(travelerKey(req.get('X-Traveler-Key')),scope.bbox)]:base;
      const result=queryTourism(candidates,scope,offset,60,intent);
      const extra=scope.bookable||result.exactFacility||(scope.evidenceOnly&&intent?.preferences.length)||scope.origin==='traveler'||(intent?.family&&!scope.theme)
        ?undefined:dining?.search(scope,Math.max(0,offset-result.total),60-result.items.length,result.markerLimit-result.markers.length,intent?.region,useCafeVisitInfo);
      if(extra?.total){
        result.total+=extra.total;
        if(result.originCounts)result.originCounts.salon+=extra.total;
        result.hasMore=offset+60<result.total;
        result.items.push(...extra.items);
        result.markers.push(...extra.markers.map(lightMarker));
        if(extra.bounds)result.bounds=result.bounds?[
          Math.min(result.bounds[0],extra.bounds[0]),Math.min(result.bounds[1],extra.bounds[1]),
          Math.max(result.bounds[2],extra.bounds[2]),Math.max(result.bounds[3],extra.bounds[3]),
        ]:extra.bounds;
      }
      const thumbnails=req.query.thumbnails==='1';
      if(thumbnails&&getCovers){
        const covers=getCovers(result.items.flatMap(p=>p.registeredMarker?[]:[p.id]));
        result.items=result.items.map(p=>covers.has(p.id)?{...p,coverPhotoUrl:covers.get(p.id)}:p);
      }
      res.set('Cache-Control',scope.explore||thumbnails?'private, no-store':'private, max-age=0, must-revalidate').json(result);
    } catch(error){res.status(400).json({error:(error as Error).message});}
  });
  app.get('/api/v2/tourism/places/:id/translation',async(req,res)=>{
    const target=req.query.target;
    if(!isContentLanguage(target)){res.status(400).json({error:'Unsupported language'});return;}
    const place=lookup(req.params.id)||getShared?.('',undefined).find(p=>p.id===req.params.id);
    if(!place){res.status(404).json({error:'Place not found'});return;}
    const text=[place.name,place.description,place.originStory,place.photoTip,...businessDetailText(place.business?.details)].map(field=>String(field??'').slice(0,1800));
    try{res.set('Cache-Control','private, no-store').json(await translateFields(text,target));}
    catch(error){res.status(error instanceof TranslationBusy?429:503).json({error:'Translation unavailable'});}
  });
  app.get('/api/v2/tourism/viewport',(req,res)=>{
    try{
      const scope=parseTourismScope(req.query),bounds=scope.bbox;if(!bounds)throw Error('지도 범위를 확인해 주세요.');
      const facility=isFacilityKind(scope.facility??'');
      const candidates=candidatesFor(scope).filter(p=>matchesTourism(p,{...scope,bbox:undefined}));
      const found=candidates.filter(p=>insideBounds(p,bounds)),markerLimit=360;
      const sampled=sampleTourism(found,markerLimit,bounds);
      let nearest:StoryPlace|undefined;
      if(facility){
        const [west,south,east,north]=bounds;
        const lat=(south+north)/2,lng=west<=east?(west+east)/2:(west+east+360)/2;
        const distance=(p:StoryPlace)=>haversineDistanceKm(lat,lng,p.lat,p.lng);
        sampled.sort((a,b)=>distance(a)-distance(b));
        if(!found.length&&scope.facility!=='diplomatic'&&!isTravelSafetyFacility(scope.facility)){
          let closestKm=120;
          for(const candidate of candidates){
            const km=distance(candidate);
            if(km<closestKm){closestKm=km;nearest=lightMarker(candidate);}
          }
        }
      }
      const extra=!scope.bookable&&(scope.theme||scope.category==='음식점'||scope.category==='카페·찻집')
        ?dining?.search(scope,0,0,markerLimit-sampled.length):undefined;
      res.set('Cache-Control',scope.bookable?'private, no-store':'private, max-age:30').json({markers:[...sampled,...extra?.markers??[]].map(lightMarker),total:found.length+(extra?.total??0),markerLimit,nearest});
    }catch(error){res.status(400).json({error:(error as Error).message});}
  });
  app.get('/api/v2/tourism/places/:id/photo',async(req,res)=>{
    const place=lookup(String(req.params.id));
    if(!place){res.status(404).json({error:'명소를 찾지 못했어요.'});return;}
    if(place.diningKind){
      const communityPhotoUrl=getCovers?.([place.id]).get(place.id);
      res.set('Cache-Control','private, no-store').json({photo:null,communityPhotoUrl,status:communityPhotoUrl?'available':'unavailable',checkedAt:place.sourceDate});
      return;
    }
    try{const result=await getPlacePhoto(place);res.set('Cache-Control','public, max-age=3600').json(result);}
    catch{res.set('Cache-Control','no-store').status(503).json({error:'대표 사진을 불러오지 못했어요. 잠시 후 다시 확인해 주세요.'});}
  });
  app.get('/api/v2/tourism/places/:id',(req,res)=>{
    const place=lookup(String(req.params.id));
    if(!place){res.status(404).json({error:'명소를 찾지 못했어요.'});return;}
    res.json({place});
  });
}
