import {PLACE_THEMES,placeQueryTerms,type PlaceThemeId} from './placeThemes.ts';
import {placeCategory,type StoryPlace} from './travelPlaces.ts';
import type {TourismScope} from './tourismTypes.ts';

const rules:[PlaceThemeId,RegExp][]=[
  ['photo',/사진\s*(?:찍기\s*좋은|찍을\s*만한|찍을|명소|스폿)|포토존/g],
  ['night',/(?<![\p{L}\p{N}])(?:야경|일몰|노을|전망대)(?:이|을|를|가)?(?![\p{L}\p{N}])/gu],
  ['cafe',/(?<![\p{L}\p{N}])(?:카페|찻집|커피숍|디저트)(?:에서|를|가|을)?(?![\p{L}\p{N}])/gu],
  ['food',/(?<![\p{L}\p{N}])(?:맛집|밥집|식당|음식점|밥\s*먹을)(?:에서|을|이|가)?(?![\p{L}\p{N}])/gu],
  ['culture',/(?<![\p{L}\p{N}])(?:미술관|박물관|전시|실내)(?:을|를|가)?(?![\p{L}\p{N}])/gu],
  ['heritage',/(?<![\p{L}\p{N}])(?:한옥|고궁|사찰|전통\s*마을)(?:을|를|이|가)?(?![\p{L}\p{N}])/gu],
  ['walk',/(?<![\p{L}\p{N}])(?:산책(?:하기|할)?|피크닉|걷기\s*좋은|공원)(?:을|를|이|가)?(?![\p{L}\p{N}])/gu],
  ['events',/(?<![\p{L}\p{N}])(?:축제|행사|이벤트)(?:을|를|이|가)?(?![\p{L}\p{N}])/gu],
];
const traits=[
  {label:'조용한 분위기',phrase:/조용한|한적한|아늑한|차분한|\b(?:quiet|peaceful)\b/gi,evidence:/조용|한적|아늑|차분|\b(?:quiet|peaceful)\b/i,negative:/조용하지\s*않|한적하지\s*않|아늑하지\s*않|차분하지\s*않|\bnot\s+(?:very\s+)?(?:quiet|peaceful)\b/i},
  {label:'주차 가능',phrase:/주차\s*(?:가능한?|되는|하기\s*편한|편한)|주차장\s*있는|\b(?:with (?:free )?parking|parking available)\b/gi,evidence:/주차\s*(?:가능|시설|장\s*(?:있|완비|보유|이용\s*가능))|(?:전용|무료|유료)\s*주차장|\b(?:free parking|parking available|on-site parking)\b/i,negative:/주차[^.!?\n]{0,14}(?:불가|금지|제한|없[음는다어]|어려|안\s*됨)|\bno parking\b/i},
  {label:'반려동물 동반',phrase:/반려동물\s*동반(?:\s*가능한)?|강아지랑|반려견과\s*갈|\b(?:pet|dog)[ -]friendly\b/gi,evidence:/반려(?:동물|견)\s*(?:동반|입장)|애견\s*동반|\b(?:pet|dog)[ -]friendly\b/i,negative:/(?:반려동물|반려견|애견)[^.!?\n]{0,14}(?:불가|금지|제한|안\s*됨)|\b(?:no (?:pets|dogs)|(?:pets|dogs) (?:not allowed|prohibited))\b/i},
  {label:'휠체어 접근',phrase:/휠체어\s*(?:접근(?:이?\s*가능한?)?|이용(?:이?\s*가능한?)?|로\s*갈)|\bwheelchair[ -]accessible\b/gi,evidence:/휠체어\s*(?:접근|이용|출입)\s*(?:가능|지원)|휠체어\s*접근$|\bwheelchair[ -]accessible\b/i,negative:/휠체어[^.!?\n]{0,18}(?:불가|제한|어려|없[음는다어]|안\s*됨)|\bnot wheelchair[ -]accessible\b/i},
  {label:'현지인 추천',phrase:/현지인(?:들)?(?:(?:이|의)\s*(?:추천하는|자주\s*가는|찾는|즐겨\s*찾는))?/g,evidence:/현지인(?:들)?(?:의|이|도)?\s*(?:추천|단골|즐겨\s*찾|자주\s*가)/,negative:/현지인[^.!?\n]{0,14}(?:안\s*가|않|없)/},
] as const;
const local=/(?:내\s*주변|내\s*위치|현재\s*위치|지금\s*있는\s*곳)(?:에서|에|의|\s*근처)?/g;
const screen=/(?:현재|이)\s*지도(?:에서|에)?/g;
const family=/아이(?:들)?(?:와\s*함께|랑|와|하고)|아기랑|가족(?:과|끼리|이)\s*(?:함께)?/g;
const rain=/비\s*(?:올\s*때|오는\s*날|가\s*오는\s*날)/g;
const filler=/갈\s*만한\s*(?:곳|장소)?|가볼\s*만한\s*(?:곳|장소)?|가기\s*좋은\s*(?:곳|장소)?|가고\s*싶어|하기\s*좋은|볼\s*만한|어디\s*있어|알려\s*줘|보여\s*줘|찾아\s*줘|추천\s*해\s*줘|갈\s*곳/g;
const joiners=new Set(['곳','장소','좋은','예쁜','근처','주변','있어','좀','줘','그리고','또는','아니면','있는','추천','찾기','함께']);
const regionAliases:Record<string,string>={'한국':'대한민국','제주도':'제주','서울시':'서울','부산시':'부산','오사카시':'오사카','동경':'도쿄'};
const countriesByCity:Record<string,string>={'파리':'프랑스','도쿄':'일본','오사카':'일본','방콕':'태국','타이베이':'중화민국','바르셀로나':'스페인','하노이':'베트남','발리':'인도네시아','런던':'영국'};
const placeTypes=new Set(['카페','찻집','맛집','밥집','식당','음식점','박물관','미술관','공원','전망대']);
const multilingualCities:Record<string,string>={seoul:'서울',busan:'부산',jeju:'제주',suwon:'수원',uiwang:'의왕',seongsu:'성수',incheon:'인천',tokyo:'도쿄',osaka:'오사카',taipei:'타이베이','ソウル':'서울','서울':'서울','首尔':'서울','首爾':'서울','釜山':'부산','済州':'제주','濟州':'제주','济州':'제주','東京':'도쿄','东京':'도쿄','大阪':'오사카','台北':'타이베이','臺北':'타이베이'};
const multilingualTypes:[RegExp,string][]=[
  [/^(?:caf[eé]s?|coffee\s+shops?|カフェ|喫茶店|咖啡[馆館店])$/i,'카페'],
  [/^(?:restaurants?|local\s+food|レストラン|グルメ|餐[厅廳]|美食)$/i,'맛집'],
  [/^(?:art\s+museums?|museums?|博物[馆館]|美[术術][馆館])$/i,'박물관'],
  [/^(?:parks?|公[园園])$/i,'공원'],
  [/^(?:night\s+views?|夜景)$/i,'야경'],
  [/^(?:festivals?|events?|お祭り|イベント|节日|節日|活動|活动)$/i,'행사'],
];
function localizedPhrase(input:string) {
  const phrase=input.replace(/[?!。？！]+$/,'').trim();
  const english=phrase.match(/^(.+?)\s+(?:in|near|around)\s+(.+)$/i);
  const eastAsian=phrase.match(/^(.+?)(?:周辺の|附近的|附近|の|的)(.+)$/);
  const localPrefix=phrase.match(/^(?:近くの|現在地周辺の|我附近的|附近的?)(.+)$/);
  const region=(english?.[2]??eastAsian?.[1])?.toLowerCase();
  const topic=english?.[1]??localPrefix?.[1]??eastAsian?.[2]??phrase;
  const type=multilingualTypes.find(([pattern])=>pattern.test(topic))?.[1];
  if(type&&(localPrefix||region==='me'||region==='my location'))return `내 주변 ${type}`;
  if(type&&region&&Object.hasOwn(multilingualCities,region))return `${multilingualCities[region]}에서 ${type}`;
  return type&&!region?type:input;
}

export type MapSearchIntent={
  keyword:string;region?:string;nearby?:'home'|'map';theme?:PlaceThemeId;family:boolean;preferences:string[];
};

export function interpretMapSearch(query:string):MapSearchIntent {
  let working=query.normalize('NFKC').trim();
  const preferences:string[]=[];
  for(const {label,phrase} of traits){
    const next=working.replace(phrase,' ');
    if(next!==working)preferences.push(label);
    working=next;
  }
  working=localizedPhrase(working.trim().replace(/\s+/g,' '));
  const inMap=working.replace(screen,' ');
  const withoutLocal=inMap.replace(local,' ');
  const nearby=inMap!==working?'map':withoutLocal!==inMap?'home':undefined;
  working=withoutLocal;
  const withoutFamily=working.replace(family,' ');
  const forFamily=withoutFamily!==working;
  working=withoutFamily.replace(rain,' ');
  const indoors=working!==withoutFamily;
  // A location particle keeps explicit requests outside the default map area.
  const anchor=working.match(/(?:^|\s)([\p{L}\p{N}]+?)(?:에서|의\s*근처|\s+근처|\s+주변)(?=\s|$|[,!?])/u);
  const region=anchor&&!placeTypes.has(anchor[1])?(regionAliases[anchor[1]]??anchor[1]):undefined;
  if(region&&anchor)working=working.replace(anchor[0],` ${region} `);
  const requested=rules.flatMap(([theme,pattern])=>{
    const at=working.search(pattern);
    return at>=0?[{theme,pattern,at}]:[];
  }).sort((a,b)=>a.at-b.at)[0];
  if(requested){
    // Preserve specific words such as a venue name or dish alongside the category.
    if(!['night','heritage','culture'].includes(requested.theme))working=working.replace(requested.pattern,' ');
    else if(requested.theme==='night')working=working.replace(requested.pattern,' ');
    else if(requested.theme==='culture')working=working.replace(/(?:^|\s)실내(?=\s|$)/g,' ');
  }
  const keyword=working.replace(filler,' ').trim().split(/\s+/).filter(word=>!joiners.has(word))
    .map(word=>regionAliases[word]??word).join(' ').replace(/[?!,。]+$/,'').trim();
  return {keyword,region,nearby,theme:requested?.theme??(indoors?'culture':undefined),family:forFamily,preferences};
}

export function mapSearchCriteria(intent:MapSearchIntent) {
  return [intent.region,intent.theme&&PLACE_THEMES[intent.theme].label,intent.family&&'아이와 함께',...intent.preferences].filter(Boolean) as string[];
}

export function resolveMapSearchScope(scope:TourismScope,intent:MapSearchIntent):TourismScope {
  const country=intent.region&&Object.hasOwn(countriesByCity,intent.region)?countriesByCity[intent.region]:undefined;
  return {...scope,query:intent.keyword,theme:scope.theme??intent.theme,...(country?{area:'overseas',country}:{})};
}

export function matchesMapSearchIntent(place:StoryPlace,intent:MapSearchIntent,theme?:PlaceThemeId) {
  if(intent.region){
    const region=intent.region.toLowerCase();
    const address=[place.country,place.province,place.cityName,place.district,place.neighborhood,place.address].filter(Boolean).join(' ');
    const namedForeignPlace=Object.hasOwn(countriesByCity,region)&&place.country===countriesByCity[region]&&place.name.startsWith(region);
    if(!namedForeignPlace&&!address.normalize('NFKC').toLowerCase().split(/[^\p{L}\p{N}]+/u).some(part=>part.startsWith(region)))return false;
  }
  if(!intent.family||theme)return true;
  return ['공원·호수','박물관·미술관','과학·체험','해변'].includes(placeCategory(place))||
    /(?:어린이|아이와|가족\s*단위).{0,18}(?:체험|추천|전용|놀이터|즐기)/.test(place.description);
}

export function mapSearchConditions(place:StoryPlace,intent:MapSearchIntent) {
  const fields=[place.description,place.registeredMarker?.memo,...place.business?.features??[],...place.communityObject?.features??[]];
  const matched:string[]=[];
  let mismatch=false;
  for(const trait of traits)if(intent.preferences.includes(trait.label)){
    const reviewed=trait.label==='주차 가능'?place.cafeVisitInfo?.parking?.available:
      trait.label==='조용한 분위기'&&place.cafeVisitInfo?.quiet?true:undefined;
    if(reviewed===false||reviewed===undefined&&fields.some(value=>value&&trait.negative.test(value)))mismatch=true;
    else if(reviewed||fields.some(value=>value&&trait.evidence.test(value)))matched.push(trait.label);
  }
  return {matched,mismatch};
}

export function mapSearchEvidence(place:StoryPlace,intent:MapSearchIntent) {
  return mapSearchConditions(place,intent).matched;
}

export function useDefaultSearchArea(intent:MapSearchIntent) {
  return !!intent.nearby||(!placeQueryTerms(intent.keyword).length&&!!(intent.theme||intent.family||intent.preferences.length));
}
