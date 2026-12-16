import {readFile,writeFile,mkdir,rename} from 'node:fs/promises';
import path from 'node:path';
import type {StoryPlace} from '../src/mobile/travelPlaces.ts';
import type {PlacePhoto,PlacePhotoResult} from '../src/mobile/placePhotoTypes.ts';

type Entity={id?:string;labels?:Record<string,{value:string}>;aliases?:Record<string,{value:string}[]>;claims?:Record<string,{rank?:string;mainsnak?:{datavalue?:{value:any}}}[]>};
const USER_AGENT='OneWorldTravel/0.3 (representative place photos; source attribution shown in app)';
const wiki='https://www.wikidata.org/w/api.php',commons='https://commons.wikimedia.org/w/api.php';
const curatedEntities:Record<string,string>={'place-uiwang-rail':'Q11273675','place-uiwang-wangsong':'Q19161870','place-uiwang-baekun':'Q12597864','place-seoul-national-museum':'Q494407','place-seoul-namsan':'Q69134','place-seoul-gyeongbokgung':'Q10855678','place-world-tokyo-tower':'Q183536','place-world-paris-eiffel':'Q243'};
const cleanName=(value:string)=>value.normalize('NFKC').toLowerCase().replace(/[\s·_()（）-]/g,'');
export function textOnly(value:unknown):string{
  return String(value||'').replace(/<[^>]*>/g,' ').replace(/&#(x[\da-f]+|\d+);/gi,(_,s)=>{const n=s[0].toLowerCase()==='x'?parseInt(s.slice(1),16):Number(s);return n>0&&n<=0x10ffff?String.fromCodePoint(n):'';}).replace(/&(?:amp|quot|apos|lt|gt|nbsp);/g,s=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>','&nbsp;':' '}[s]||'')).replace(/\s+/g,' ').trim().slice(0,700);
}
function secureUrl(value:unknown,host:string){try{const u=new URL(String(value));return u.protocol==='https:'&&u.hostname===host&&!u.username&&!u.password?u.href:'';}catch{return '';}}
export function commonsPhoto(info:any,title:string):PlacePhoto|null{
  const meta=info?.extmetadata||{},license=textOnly(meta.LicenseShortName?.value),licenseUrl=secureUrl(String(meta.LicenseUrl?.value||'').replace(/^http:\/\/creativecommons\.org\//,'https://creativecommons.org/'),'creativecommons.org');
  const accepted=/^CC (?:BY(?:-SA)? (?:1\.0|2\.[05]|3\.0|4\.0)(?: [a-z]{2})?|0(?: 1\.0)?)$/i.test(license)||/^Public domain$/i.test(license);
  if(!accepted||textOnly(meta.Restrictions?.value)||!/^image\/(jpeg|png|webp)$/.test(info?.mime||''))return null;
  const url=secureUrl(info.thumburl||info.url,'upload.wikimedia.org')||secureUrl(info.thumburl,'thumb.wikimedia.org'),sourceUrl=secureUrl(info.descriptionurl,'commons.wikimedia.org');
  if(!url||!sourceUrl||!sourceUrl.includes('/wiki/File:')||!url.includes('/wikipedia/commons/')||!info.width||info.width<400||info.height<250)return null;
  const publicDomain=/^Public domain$/i.test(license),author=textOnly(meta.Artist?.value||meta.Credit?.value);
  if(!author||(!publicDomain&&!/^https:\/\/creativecommons.org\/(licenses\/by(?:-sa)?\/|publicdomain\/zero\/)/.test(licenseUrl)))return null;
  const imageUrl=new URL(url);imageUrl.search='';
  return {url:imageUrl.href,sourceUrl,author,license,licenseUrl:licenseUrl||(publicDomain?'https://creativecommons.org/publicdomain/mark/1.0/':''),title:textOnly(title.replace(/^File:/,'')),provider:'Wikimedia Commons',width:info.thumbwidth||info.width,height:info.thumbheight||info.height};
}
const distanceKm=(a:{lat:number;lng:number},b:{latitude:number;longitude:number})=>{const rad=Math.PI/180,dlat=(b.latitude-a.lat)*rad,dlng=(b.longitude-a.lng)*rad,q=Math.sin(dlat/2)**2+Math.cos(a.lat*rad)*Math.cos(b.latitude*rad)*Math.sin(dlng/2)**2;return 12742*Math.asin(Math.min(1,Math.sqrt(q)));};
export function entityMatchesPlace(entity:Entity,place:StoryPlace){
  const names=[...Object.values(entity.labels||{}).map(x=>x.value),...Object.values(entity.aliases||{}).flatMap(x=>x.map(n=>n.value))];
  if(!names.some(n=>cleanName(n)===cleanName(place.name)))return false;
  return (entity.claims?.P625||[]).some(c=>{const value=c.mainsnak?.datavalue?.value;return c.rank!=='deprecated'&&value?.globe==='http://www.wikidata.org/entity/Q2'&&Number.isFinite(value.latitude)&&Number.isFinite(value.longitude)&&distanceKm(place,value)<=4;});
}
let providerCooldownUntil=0;
async function getJson(base:string,params:Record<string,string>,signal?:AbortSignal){
  if(Date.now()<providerCooldownUntil)throw Error('Photo provider cooling down');
  const url=new URL(base);url.search=new URLSearchParams({...params,format:'json'}).toString();
  const r=await fetch(url,{signal:signal?AbortSignal.any([signal,AbortSignal.timeout(8000)]):AbortSignal.timeout(8000),headers:{'User-Agent':USER_AGENT,'Accept':'application/json'}});
  if(r.status===429||r.status===503){const value=r.headers.get('Retry-After')||'',seconds=Number(value),until=Number.isFinite(seconds)&&seconds>0?Date.now()+seconds*1000:Date.parse(value);providerCooldownUntil=Math.max(Date.now()+60000,Number.isFinite(until)?until:0);}
  if(!r.ok)throw Error('Photo metadata provider unavailable');const data=await r.json();if(data.error)throw Error('Photo metadata provider error');return data;
}
async function findEntity(place:StoryPlace,signal:AbortSignal):Promise<Entity|null>{
  const qid=curatedEntities[place.id]||place.sourceUrl?.match(/^https:\/\/www\.wikidata\.org\/wiki\/(Q\d+)$/)?.[1];
  if(qid){const data=await getJson(wiki,{action:'wbgetentities',ids:qid,props:'claims'},signal);return data.entities?.[qid]||null;}
  const search=await getJson(wiki,{action:'wbsearchentities',search:place.name,language:'ko',uselang:'ko',limit:'6'},signal);
  const ids=(search.search||[]).map((x:any)=>x.id).filter((id:unknown)=>typeof id==='string'&&/^Q\d+$/.test(id));if(!ids.length)return null;
  const data=await getJson(wiki,{action:'wbgetentities',ids:ids.join('|'),props:'claims|labels|aliases',languages:'ko|en'},signal);
  return (Object.values(data.entities||{}) as Entity[]).find(e=>entityMatchesPlace(e,place))||null;
}
function officialLakePhoto(place:StoryPlace):PlacePhoto|null{
  // These two exact city pages explicitly state KOGL type 1; other city pages are not assumed to share it.
  const wangsong=place.id==='place-uiwang-wangsong'||(place.name==='왕송호수공원'&&place.district==='의왕시');
  const baekun=place.id==='place-uiwang-baekun';if(!wangsong&&!baekun)return null;
  const slug=wangsong?'UWTOURSEE0107':'UWTOURSEE0106',media=wangsong?'2767':'2764';
  return {url:`https://www.uiwang.go.kr/comm/getFile?srvcId=MEDIA&upperNo=${media}&fileTy=MEDIA&fileNo=1`,sourceUrl:'https://www.uiwang.go.kr/culture/'+slug,author:'의왕시',license:'공공누리 제1유형',licenseUrl:'https://www.kogl.or.kr/info/licenseType1.do',title:wangsong?'왕송호수 전경':'백운호수 전경',provider:'의왕시'};
}
export async function resolvePlacePhoto(place:StoryPlace):Promise<PlacePhoto|null>{
  if(place.isUserCreated||place.communityObject)return null;
  const official=officialLakePhoto(place);if(official)return official;
  const signal=AbortSignal.timeout(22000),entity=await findEntity(place,signal);
  const files=(entity?.claims?.P18||[]).filter(c=>c.rank!=='deprecated').map(c=>c.mainsnak?.datavalue?.value).filter((x:unknown)=>typeof x==='string'&&/\.(jpe?g|png|webp)$/i.test(x)).slice(0,3) as string[];
  if(!files.length)return null;
  const info=await getJson(commons,{action:'query',titles:files.map(f=>'File:'+f).join('|'),prop:'imageinfo|templates',tllimit:'100',iiprop:'url|extmetadata|size|mime',iiurlwidth:'960',iiextmetadatalanguage:'en',redirects:'1'},signal);
  const pages=Object.values(info.query?.pages||{}) as any[];
  for(const file of files){const page=pages.find(p=>p.title===`File:${file.replace(/_/g,' ')}`)||pages.find(p=>p.title===`File:${file}`);if(page){
    // A free photograph license alone does not clear a separate architectural copyright warning.
    const warnings=(page.templates||[]).some((t:any)=>/Template:(?:NoFoP|FoP-France|FoP-Italy|FoP-partial|Copyrighted|De minimis)/i.test(t.title));
    if(warnings||file==='Cour Napoléon at night - Louvre.jpg')continue;
    const photo=commonsPhoto(page.imageinfo?.[0],page.title);if(photo)return photo;
  }}
  return null;
}

type Cached=PlacePhotoResult&{identity:string;expires:number};
const cachePath=path.resolve(process.env.DATA_DIR||'data','place-photo-cache.json');
const cache=new Map<string,Cached>(),pending=new Map<string,Promise<PlacePhotoResult>>();let active=0;
const loaded=readFile(cachePath,'utf8').then(raw=>{const rows=JSON.parse(raw);for(const [id,entry]of Object.entries(rows).slice(-1000))if(entry&&typeof entry==='object'&&'expires'in entry&&Number(entry.expires)>Date.now())cache.set(id,entry as Cached);}).catch(()=>{});
let persist=Promise.resolve();
const save=()=>{persist=persist.then(async()=>{await mkdir(path.dirname(cachePath),{recursive:true});await writeFile(cachePath+'.tmp',JSON.stringify(Object.fromEntries(cache)));await rename(cachePath+'.tmp',cachePath);}).catch(()=>{});};
export async function getPlacePhoto(place:StoryPlace):Promise<PlacePhotoResult>{
  await loaded;const identity=JSON.stringify(['v2',place.name,place.lat,place.lng,place.sourceUrl]),hit=cache.get(place.id);
  if(hit&&hit.identity===identity&&hit.expires>Date.now())return {photo:hit.photo,status:hit.status,checkedAt:hit.checkedAt};
  const existing=pending.get(place.id);if(existing)return existing;
  if(active>=2)throw Error('Photo service busy');
  const work=(async()=>{active++;try{const photo=await resolvePlacePhoto(place),entry:Cached={photo,status:photo?'available':'unavailable',checkedAt:new Date().toISOString(),identity,expires:Date.now()+(photo?7*86400000:6*3600000)};cache.set(place.id,entry);while(cache.size>1000)cache.delete(cache.keys().next().value!);save();return {photo:entry.photo,status:entry.status,checkedAt:entry.checkedAt};}finally{active--;pending.delete(place.id);}})();
  pending.set(place.id,work);return work;
}
