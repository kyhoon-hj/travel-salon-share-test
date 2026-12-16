import stories from './data/daejeon-place-stories.json' with {type:'json'};
import { createHash } from 'node:crypto';
import type { StoryPlace, PlaceFilter } from '../src/mobile/travelPlaces.ts';
const PROVINCES = ['서울특별시','부산광역시','대구광역시','인천광역시','광주광역시','대전광역시','울산광역시','세종특별자치시','경기도','강원특별자치도','충청북도','충청남도','전북특별자치도','전라남도','경상북도','경상남도','제주특별자치도'];
export function canonicalProvince(value: string) {
  const aliases: Record<string,string> = {서울:'서울특별시',부산:'부산광역시',대구:'대구광역시',인천:'인천광역시',광주:'광주광역시',대전:'대전광역시',울산:'울산광역시',세종:'세종특별자치시',경기:'경기도',강원:'강원특별자치도',강원도:'강원특별자치도',충북:'충청북도',충남:'충청남도',전북:'전북특별자치도',전라북도:'전북특별자치도',전남:'전라남도',경북:'경상북도',경남:'경상남도',제주:'제주특별자치도',제주도:'제주특별자치도'};
  return aliases[value] || (PROVINCES.includes(value)?value:'');
}
export const clean = (value: unknown) => String(value ?? '').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();
export function addressRegion(land: string, road = '') {
  const text = clean(land) || clean(road), tokens = text.split(' ');
  const province = canonicalProvince(tokens[0]);
  if (!province) return { province:'',district:'',neighborhood:'' };
  let index = 1; const cities: string[] = [];
  while (index < tokens.length && /^[가-힣]+[시군구]$/.test(tokens[index])) cities.push(tokens[index++]);
  const district = cities.join(' ') || (province === '세종특별자치시' ? '세종시' : '');
  // Legal address areas, not inferred administrative boundaries. Never substitute a road name.
  let neighborhood = /(?:동|읍|면|\d가)$/.test(tokens[index] || '') ? tokens[index] : '';
  if (!neighborhood) neighborhood = clean(road).match(/\(([가-힣\d·]+(?:동|읍|면|\d가))[,)]/)?.[1] || '';
  return {province,district,neighborhood};
}
export const DOMESTIC_SOURCES = [
  {id:'15021141',name:'전국관광지정보표준데이터',nameKey:'TRRSRT_NM',storyKey:'TRRSRT_INTRCN'},
  {id:'15017323',name:'전국박물관미술관정보표준데이터',nameKey:'FCLTY_NM',storyKey:'FCLTY_INTRCN'},
  {id:'15021147',name:'전국향토유산표준데이터',nameKey:'RELICS_NM',storyKey:'RELICS_INTRCN'},
];
export function visitableHeritage(row: Record<string,string>) {
  if (/무형/.test(`${row.RELICS_KND} ${row.RELICS_SE}`)) return false;
  // Exclude movable objects and private document/collection addresses from destination pins.
  return /건조물|건축|건물|유적|사적|명승|천연기념물|자연유산|성터|성곽|산성|절터|사찰|석탑|석불|마애|고분|무덤|분묘|묘역|지석묘|정려|정자|누각|가옥|고택|사당|사우|서원|향교|재실|집터|비석|비각|석조물|다리|교량|수목|노거수|바위|유허/.test(row.RELICS_SE || '');
}
function category(name: string, sourceId: string): PlaceFilter {
  if (sourceId === '15017323') return '박물관·미술관';
  if (/사찰|절터|향일암|불국사|봉은사|조계사|해인사|통도사|[가-힣]{2,}사(?: |$)/.test(name)) return '절·사찰';
  if (/박물관|미술관|기념관/.test(name)) return '박물관·미술관';
  if (/해수욕장|해변/.test(name)) return '해변';
  if (/공원|호수|수목원|휴양림|숲|정원/.test(name) && !/국립공원/.test(name)) return '공원·호수';
  if (/산(?: |$)|계곡|산국립공원/.test(name)) return '산';
  return sourceId === '15021147' ? '고궁·유산' : '랜드마크';
}
export function normalizeDomestic(row: Record<string,string>, source: typeof DOMESTIC_SOURCES[number]): StoryPlace|null {
  const name = clean(row[source.nameKey]), lat = Number(row.LATITUDE), lng = Number(row.LONGITUDE);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || lat<32 || lat>39 || lng<124 || lng>132) return null;
  if (source.id==='15021147' && !visitableHeritage(row)) return null;
  const region = addressRegion(row.LNMADR, row.RDNMADR);
  if (!region.province) return null;
  const address = clean(row.RDNMADR || row.LNMADR), rawStory = clean(row[source.storyKey]);
  const correction=region.province==='대전광역시' && source.id==='15021141' ? (stories as Record<string,string[]>)[name] : undefined;
  const story=(/^[yn]$/i.test(rawStory)?'':rawStory)||correction?.[0]||'';
  const catalogCategory = category(name,source.id);
  const id = 'tour-kr-' + createHash('sha256').update(`${name}|${region.province}|${region.district}|${lat.toFixed(4)}|${lng.toFixed(4)}`).digest('hex').slice(0,20);
  const website = clean(row.HOMEPAGE_URL);
  return {id,name,country:'대한민국',...region,cityId:region.district,cityName:region.district||region.province,lat,lng,address,category:catalogCategory,catalogCategory,
    specialtyMaterial:catalogCategory,isFeatured:0,catalog:true,
    description:story || `${region.province} ${region.district}에 등록된 ${catalogCategory}입니다.`,
    sourceName:source.name,sourceUrl:`https://www.data.go.kr/data/${source.id}/standard.do`,sourceDate:clean(row.REFERENCE_DATE),
    ...(story?{originStory:story}:{}),...(correction && story===correction[0]?{storyUrl:correction[1]}:{}),...(/^https?:\/\//.test(website)?{website}:{}),
  };
}
export function deduplicate(places: StoryPlace[]) {
  const groups = new Map<string,StoryPlace[]>(); const result:StoryPlace[] = [];
  for (const place of [...places].sort((a,b)=>(b.sourceDate||'').localeCompare(a.sourceDate||'') || b.description.length-a.description.length)) {
    const key = `${place.country}|${place.name.replace(/[\s()·]/g,'')}`;
    const group = groups.get(key) || [];
    if (group.some(p=>Math.abs(p.lat-place.lat)<.001 && Math.abs(p.lng-place.lng)<.001)) continue;
    group.push(place);groups.set(key,group);result.push(place);
  }
  return result.sort((a,b)=>a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id));
}
