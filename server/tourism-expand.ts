import {addressRegion,canonicalProvince,clean,normalizeDomestic} from './tourism-normalize.ts';
import type {StoryPlace} from '../src/mobile/travelPlaces.ts';
export const EXTRA_SOURCES=[
  {id:'15012890',name:'전국도시공원정보표준데이터',nameKey:'PARK_NM',storyKey:'travelStory'},
  {id:'15013111',name:'전국자연휴양림표준데이터',nameKey:'RCRFRST_NM',storyKey:'travelStory'},
];
export function normalizeExtraDomestic(row:Record<string,string>,source:typeof EXTRA_SOURCES[number]):StoryPlace|null {
  const park=source.id==='15012890',area=Number(clean(park?row.PARK_AR:row.RCRFRST_AR).replaceAll(',',''));
  if(/미운영|운영\s*중단|폐쇄|폐관|조성\s*중|개장\s*예정/.test(clean(row[source.nameKey])))return null;
  // Travel destinations, not every playground or planned neighborhood park.
  if(park&&(/어린이|소공원/.test(row.PARK_SE)||!(area>=30000||area>=10000&&/문화|역사|수변|생태|체육/.test(row.PARK_SE))))return null;
  const facilities=clean(park?[row.CLTR_FCLTY,row.CNVNNC_FCLTY,row.ETC_FCLTY].filter(Boolean).join(' · '):row.MAIN_FCLTY_NM).replaceAll('+',' · ').slice(0,450);
  const travelStory=[park?`${clean(row.PARK_NM)}은(는) ${clean(row.PARK_SE)||'도시공원'}으로 등록된 장소입니다.`:`${clean(row.RCRFRST_NM)}은(는) 산림 휴양을 위한 자연휴양림입니다.`,Number.isFinite(area)&&area>0?`등록 면적은 ${Math.round(area).toLocaleString('ko-KR')}㎡입니다.`:'',facilities?`등록 시설: ${facilities}.`:''].filter(Boolean).join(' ');
  const place=normalizeDomestic({...row,travelStory},source);if(!place)return null;
  return {...place,category:'공원·호수',catalogCategory:'공원·호수',specialtyMaterial:park?'공원 산책':'자연휴양림',catalogRank:park?Math.min(65,25+Math.log10(area)*5):60};
}
const nameKey=(p:StoryPlace)=>`${p.country}|${p.name.replace(/[\s()·]/g,'')}`;
export function appendStablePlaces(existing:StoryPlace[],additions:StoryPlace[]) {
  const result=existing.map(p=>({...p})),ids=new Map(result.map(p=>[p.id,p])),names=new Map<string,StoryPlace[]>();
  for(const p of result){const k=nameKey(p);names.set(k,[...(names.get(k)||[]),p]);}
  let added=0,enriched=0;
  for(const p of additions){
    const old=ids.get(p.id)||names.get(nameKey(p))?.find(o=>Math.abs(o.lat-p.lat)<.01&&Math.abs(o.lng-p.lng)<.01);
    if(old){
      // Never replace canonical IDs/coordinates: community photos and recommendations refer to them.
      if(p.catalogRank)old.catalogRank=Math.max(old.catalogRank||0,p.catalogRank);
      if(p.storyUrl&&!old.storyUrl)old.storyUrl=p.storyUrl;
      if(p.website&&!old.website)old.website=p.website;
      if(!old.district&&p.district)old.district=p.district;
      if(!old.neighborhood&&p.neighborhood)old.neighborhood=p.neighborhood;
      // Keep descriptions and their original provenance together.
      enriched++;continue;
    }
    result.push(p);ids.set(p.id,p);const k=nameKey(p);names.set(k,[...(names.get(k)||[]),p]);added++;
  }
  return {places:result.sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id)),added,enriched};
}
export function koreanRegion(id:string,entities:Record<string,any>) {
  let cursor=id;const visited=new Set<string>(),parts:string[]=[];
  for(let i=0;i<8&&cursor&&!visited.has(cursor);i++){
    visited.add(cursor);const entity=entities[cursor],name=entity?.labels?.ko?.value||'';
    const province=canonicalProvince(name);if(province)return addressRegion([province,...parts.reverse()].join(' '));
    if(name&&/^[가-힣\d]+[시군구동읍면]$/.test(name))parts.push(name);
    cursor=entity?.claims?.P131?.find((c:any)=>c.rank!=='deprecated')?.mainsnak?.datavalue?.value?.id||'';
  }
  return null;
}
