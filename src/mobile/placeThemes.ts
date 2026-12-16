import {placeCategory,type StoryPlace} from './travelPlaces.ts';
import type {Coord} from './types.ts';
import type {MapBounds} from './tourismTypes.ts';

export const PLACE_THEMES = {
  photo:{label:'사진 명소',icon:'📷',terms:/사진\s*명소|사진\s*스폿|포토\s*존|촬영\s*명소|photo\s*spot/i},
  food:{label:'맛집',icon:'🍜',terms:/맛집|식당|음식점|먹거리|레스토랑|restaurant|local food/i},
  cafe:{label:'카페·찻집',icon:'🍵',terms:/카페|찻집|다원|커피|전통차|베이커리|caf[eé]|coffee|tea house/i},
  walk:{label:'산책·피크닉',icon:'🧺',terms:/산책|피크닉|공원|수목원|호수|잔디|둘레길|picnic|park/i},
  culture:{label:'전시·박물관',icon:'🎨',terms:/미술관|박물관|전시관|갤러리|박람회|museum|gallery|exhibition/i},
  night:{label:'야경·전망',icon:'🌙',terms:/야경|전망대|노을|일몰|전망\s*명소|night view|sunset|observatory/i},
  heritage:{label:'역사·전통',icon:'🏯',terms:/세계유산|한옥|고궁|전통\s*마을|유적|왕릉|사찰|heritage|historic|temple/i},
  events:{label:'행사·이벤트',icon:'🎈',terms:/축제|이벤트|행사|festival|event/i},
} as const;
export type PlaceThemeId=keyof typeof PLACE_THEMES;
export const isPlaceTheme=(value:string):value is PlaceThemeId=>Object.hasOwn(PLACE_THEMES,value);

function tags(place:StoryPlace) {
  return [place.name,place.category,place.catalogCategory,place.specialtyMaterial,place.description,
    ...place.aliases??[],...place.business?.features??[],...place.communityObject?.features??[]].filter(Boolean).join(' ');
}

export function matchesPlaceTheme(place:StoryPlace,theme:PlaceThemeId) {
  if(theme==='photo'&&(place.photoSpot||place.registeredMarker?.photoUrl))return true;
  if(theme==='food'||theme==='cafe'){
    if(place.diningKind)return place.diningKind===theme;
    const category=placeCategory(place);
    if(category==='음식점'||category==='카페·찻집')return category===(theme==='food'?'음식점':'카페·찻집');
    const knownFood=place.communityObject?.kind==='food'||place.registeredMarker?.registeredPlaceKind==='food'||place.category==='맛집';
    const identity=`${place.name} ${place.category} ${place.aliases?.join(' ')??''}`;
    const cafe=PLACE_THEMES.cafe.terms.test(identity);
    if(theme==='cafe')return cafe&&category!=='도서관';
    return !cafe&&(knownFood||PLACE_THEMES.food.terms.test(identity));
  }
  if(theme==='walk'&&placeCategory(place)==='공원·호수')return true;
  if(theme==='events'&&(placeCategory(place)==='행사'||place.communityObject?.kind==='event'))return true;
  return PLACE_THEMES[theme].terms.test(tags(place));
}

const queryThemes:Record<string,PlaceThemeId>={맛집:'food',식당:'food',음식점:'food',밥집:'food',카페:'cafe',찻집:'cafe',산책:'walk',피크닉:'walk',야경:'night',전망:'night',사진명소:'photo',포토존:'photo',전시:'culture',축제:'events'};
const normalize=(text:string)=>text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const queryFillers=new Set(['내','현위치','근처','주변','추천','추천해줘','찾기','찾아줘']);

export function placeQueryTerms(query:string) {
  return query.normalize('NFKC').toLowerCase().replace(/사진\s+명소/g,'사진명소')
    .trim().split(/\s+/).map(normalize).filter(word=>word&&!queryFillers.has(word));
}

export function matchesExploreQuery(place:StoryPlace,query:string) {
  if(!query)return true;
  const text=normalize(`${tags(place)} ${[place.address,place.country,place.province,place.cityName,place.district,place.neighborhood].filter(Boolean).join(' ')}`);
  const words=placeQueryTerms(query);
  const dining=words.map(word=>Object.hasOwn(queryThemes,word)?queryThemes[word]:null).find(theme=>theme==='food'||theme==='cafe');
  if(dining&&!matchesPlaceTheme(place,dining))return false;
  if(text.includes(normalize(query)))return true;
  return words.every(word=>text.includes(word)||(Object.hasOwn(queryThemes,word)&&matchesPlaceTheme(place,queryThemes[word])));
}

export function themeAreaBounds(center:Coord):MapBounds {
  const dLng=.17/Math.max(.2,Math.cos(center.lat*Math.PI/180));
  const wrap=(value:number)=>((value+180)%360+360)%360-180;
  return [wrap(center.lng-dLng),Math.max(-90,center.lat-.17),wrap(center.lng+dLng),Math.min(90,center.lat+.17)];
}
