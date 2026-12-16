import { createHash } from 'node:crypto';
import type { Express } from 'express';
import { validCoord, type RoadCamera } from '../src/mobile/types.ts';

const fintraffic = 'https://tie.digitraffic.fi/api/weathercam/v1/stations';
const fintrafficTerms = 'https://www.digitraffic.fi/en/terms-of-service/';
const koreaSource = 'https://www.data.go.kr/data/15040466/openapi.do';
const koreaTerms = 'https://www.kogl.or.kr/info/licenseType1.do';
const koreaViewer = 'https://www.its.go.kr/';
const browserAgent = 'TravelSalon/0.1 (+https://github.com/jnmyhkim-art/one2)';

type PublicCamera = RoadCamera & { mediaUrl:string; mediaType:'image'|'m3u8' };
type FinStation = { geometry?:{coordinates:number[]};properties?:{
  id:string; name:string; collectionStatus?:string; state?:string; presets?:{id:string;inCollection:boolean}[];
}};
type KoreaStation = {coordx?:unknown;coordy?:unknown;cctvname?:unknown;cctvurl?:unknown;roadsectionid?:unknown};

export function fintrafficCameras(data:FinStation[]) {
  const cameras = new Map<string,PublicCamera>();
  for (const {geometry,properties} of data) {
    const [lng,lat] = geometry?.coordinates ?? [];
    if (!validCoord(lat,lng) || !properties || !/^C\d{5}$/.test(properties.id) ||
        properties.collectionStatus!=='GATHERING' || properties.state==='REMOVED') continue;
    const preset = properties.presets?.find(entry=>entry.inCollection && /^C\d{7}$/.test(entry.id) && entry.id.startsWith(properties.id));
    if (!preset) continue;
    const id = 'fi-'+properties.id;
    cameras.set(id,{id,name:properties.name?.replaceAll('_',' ')||properties.id,place:'핀란드 도로 기상 카메라',lat,lng,
      country:'FI',attribution:'Fintraffic / digitraffic.fi · CC BY 4.0',viewerUrl:'https://www.digitraffic.fi/en/road-traffic/#weather-cameras',
      licenseUrl:fintrafficTerms,playback:'unverified',mediaType:'image',mediaUrl:'https://weathercam.digitraffic.fi/'+preset.id+'.jpg'});
  }
  return [...cameras.values()];
}

export function koreaCameras(data:KoreaStation[], key:string) {
  const cameras = new Map<string,PublicCamera>();
  for (const row of data) {
    const lat=Number(row.coordy),lng=Number(row.coordx);
    if (lat<32 || lat>40 || lng<123 || lng>133 || !validCoord(lat,lng) || typeof row.cctvname!=='string' || typeof row.cctvurl!=='string') continue;
    const name=row.cctvname.trim();
    const url=URL.parse(row.cctvurl);
    // Only direct provider playback. Don't expose an upstream URL that embeds our API key.
    if (!name || !url || url.protocol!=='https:' || url.username || url.password || url.hash ||
        (key && (url.href.includes(key) || url.href.includes(encodeURIComponent(key)) || [...url.searchParams.values()].includes(key)))) continue;
    const id='its-'+createHash('sha256').update([row.roadsectionid||'', name, lat, lng].join('|')).digest('hex').slice(0,20);
    cameras.set(id,{id,name,lat,lng,place:'대한민국 고속도로·국도',country:'KR',attribution:'국토교통부 국가교통정보센터 · 공공누리 제1유형',
      viewerUrl:koreaViewer,licenseUrl:koreaTerms,playback:'unverified',mediaType:'m3u8',mediaUrl:url.href});
  }
  return [...cameras.values()];
}

function cachedFeed(load:()=>Promise<PublicCamera[]>, ttl:number) {
  let value:PublicCamera[]=[]; let until=0; let pending:Promise<PublicCamera[]>|undefined;
  return async () => {
    const now=Date.now();
    if (until>now) return value;
    if (pending) return pending;
    pending=load().then(rows=>{
      value=rows;until=Date.now()+ttl;return value;
    }).catch(()=>{
      until=Date.now()+60000;value=[];return value;
    }).finally(()=>{pending=undefined;});
    return pending;
  };
}
const loadFinland=cachedFeed(async()=>{
  const response=await fetch(fintraffic,{headers:{'Digitraffic-User':browserAgent},signal:AbortSignal.timeout(10000)});
  if (!response.ok) throw Error('FINTRAFFIC_UNAVAILABLE');
  const data=await response.json();
  if (!Array.isArray(data.features)) throw Error('FINTRAFFIC_RESPONSE');
  return fintrafficCameras(data.features);
}, 10*60000);

const koreaKey=()=>process.env.ITS_CCTV_API_KEY?.trim()||'';
const loadKorea=cachedFeed(async()=>{
  const key=koreaKey();
  if (!key) return [];
  const feeds=await Promise.allSettled(['ex','its'].map(async type=>{
    const url=new URL('https://openapi.its.go.kr:9443/cctvInfo');
    url.search=new URLSearchParams({apiKey:key,type,cctvType:'1',minX:'123',maxX:'133',minY:'32',maxY:'40',getType:'json'}).toString();
    const response=await fetch(url,{signal:AbortSignal.timeout(10000),redirect:'error'});
    if (!response.ok) throw Error('ITS_UNAVAILABLE');
    const result=await response.json();
    if (!Array.isArray(result.response?.data)) throw Error('ITS_RESPONSE');
    return result.response.data as KoreaStation[];
  }));
  return koreaCameras(feeds.flatMap(feed=>feed.status==='fulfilled'?feed.value:[]),key);
}, 2*60000);

function overview(rows:PublicCamera[],code:string,name:string):RoadCamera {
  const point=rows[0];
  return {id:'country-'+code,name,place:name,country:code,count:rows.length,overview:true,lat:point.lat,lng:point.lng,
    attribution:point.attribution,viewerUrl:point.viewerUrl,playback:'unverified'};
}
export async function cameraCatalog(country = '', region = '') {
  if (!['','KR','FI'].includes(country) || region) throw Error('UNKNOWN_REGION');
  const [kr,fi]=await Promise.all([loadKorea(),loadFinland()]);
  const countries=[...(koreaKey()?[{code:'KR',name:'대한민국',count:kr.length}]:[]),{code:'FI',name:'핀란드',count:fi.length}];
  if (!country) {
    const cameras:RoadCamera[]=[];
    if (kr.length) cameras.push(overview(kr,'KR','대한민국'));
    if (fi.length) cameras.push(overview(fi,'FI','핀란드'));
    return {cameras,countries,regions:[],total:kr.length+fi.length,overview:true};
  }
  const rows=country==='KR'?kr:fi;
  const notice=country==='KR'&&!rows.length
    ? (koreaKey()?'국내 CCTV 목록을 잠시 불러오지 못했어요.':'국내 공개 API 연결 전에는 국가교통정보센터에서 영상을 볼 수 있어요.')
    : country==='FI'&&!rows.length?'핀란드 카메라 목록을 잠시 불러오지 못했어요.':'';
  return {cameras:rows.map(({mediaUrl: _media,...camera})=>camera),countries,regions:[],total:rows.length,overview:false,
    notice, sourceUrl:country==='KR'?koreaSource:undefined, viewerUrl:country==='KR'?koreaViewer:undefined};
}

export async function officialCamera(id:string) {
  if (/^fi-C\d{5}$/.test(id)) return (await loadFinland()).find(camera=>camera.id===id);
  if (/^its-[a-f0-9]{20}$/.test(id)) return (await loadKorea()).find(camera=>camera.id===id);
}

export function mountCameraCatalog(app:Express) {
  app.get('/api/v2/camera-catalog',async (req,res)=>{
    try { res.set('Cache-Control','private, max-age=60').json(await cameraCatalog(String(req.query.country||''),String(req.query.region||''))); }
    catch { res.status(400).json({error:'국가와 지역을 다시 선택해 주세요.'}); }
  });
}
