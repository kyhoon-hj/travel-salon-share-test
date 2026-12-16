import { metForecast, MET_SOURCE, MET_SOURCE_URL } from './public-weather.ts';
import { inKmaForecastArea, kmaForecast, kmaForecastConfigured, kmaRain, kmaRainRange, kmaSky, kmaValue, KMA_FORECAST_SOURCE, KMA_FORECAST_URL } from './kma-forecast.ts';
import { kmaSatelliteConfigured, koreaCloudFrames, koreaCloudImage } from './kma-satellite.ts';
import { koreaBusStops } from './korea-bus-stops.ts';
import { capitalSubwayLines, seoulSubwayConfigured, stationsForLine, subwayFor } from './seoul-subway.ts';
import { TAGO_POSITION_SOURCE, tagoCities, tagoConfigured, tagoPositions, tagoRequestUrl, tagoRoutes, tagoRows, validTagoCity, validTagoRoute } from './tago-bus.ts';
import type { Express, Request, Response } from 'express';
import { decodePolyline, freshTime, inBounds, parseBounds, validPosition, type Bounds, type Position, type RouteMode, type RouteOptions, type RouteResult, type WeatherGrid, type WorldItem, type WorldResult } from '../src/mobile/worldData.ts';

const UA='OneWorldTravel/0.1 (+https://github.com/jnmyhkim-art/one2)';
const cache=new Map<string,{until:number;value:any}>(),pending=new Map<string,Promise<any>>();
let fetching=0;
class WorldError extends Error { status:number; constructor(message:string,status=503){super(message);this.status=status;} }
const development=()=>process.env.WORLD_DATA_MODE==='development'&&process.env.AUTH_MODE!=='toss';
const globalAisReady=()=>!!process.env.AISSTREAM_API_KEY?.trim()&&(development()||process.env.AISSTREAM_COMMERCIAL_APPROVED==='true');
function routingOrigin(){
  try {
    const url=new URL(process.env.VALHALLA_URL?.trim()||'');
    if(['http:','https:'].includes(url.protocol)&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash)return url.origin;
  } catch { /* An empty or invalid origin leaves routing disabled. */ }
}
export function worldConfig(){
  const routingConfigured=!!routingOrigin();
  const routingDomesticOnly=routingConfigured&&process.env.VALHALLA_REGION?.trim()==='KR';
  return {development:development(),weather:true,kmaForecast:kmaForecastConfigured(),kmaSatellite:kmaSatelliteConfigured(),directions:routingConfigured||(!process.env.VALHALLA_URL?.trim()&&development()),routingConfigured,routingDomesticOnly,seoulBus:!!process.env.SEOUL_BUS_API_KEY?.trim(),tagoBus:tagoConfigured(),seoulSubway:seoulSubwayConfigured(),globalAis:globalAisReady()};
}
export function aisTime(value:unknown){const m=String(value).match(/^(\d{4}-\d\d-\d\d)[ T](\d\d:\d\d:\d\d)(?:\.(\d+))?/);return m?Date.parse(`${m[1]}T${m[2]}.${(m[3]||'').slice(0,3).padEnd(3,'0')}Z`):NaN;}

async function cached<T>(key:string,ttl:number,run:()=>Promise<T>):Promise<T>{
  const hit=cache.get(key);if(hit&&hit.until>Date.now())return hit.value;
  if(pending.has(key))return pending.get(key)!;
  if(pending.size>=12)throw new WorldError('조회가 많아요. 잠시 뒤 다시 시도해 주세요.',429);
  if(cache.size>=500){for(const [k,v]of cache)if(v.until<=Date.now())cache.delete(k);if(cache.size>=500)throw new WorldError('조회 지역이 많아요. 잠시 뒤 다시 확인해 주세요.',429);}
  const task=run().then(value=>{cache.set(key,{until:Date.now()+ttl,value});return value;}).finally(()=>pending.delete(key));
  pending.set(key,task);return task;
}
async function readUrl(url:string,init:RequestInit={},text=false,onHttpError?:(status:number)=>WorldError):Promise<any>{
  if(fetching>=4)throw new WorldError('자료를 가져오고 있어요. 잠시 뒤 다시 눌러 주세요.',429);
  fetching++;
  try{
    const options=()=>({...init,redirect:'error' as const,signal:AbortSignal.timeout(18000),headers:{'User-Agent':UA,'Digitraffic-User':'oneworld-travel',...init.headers}});
    // Retry one transport failure; never retry HTTP quota/permission errors.
    let response:globalThis.Response;
    try{response=await fetch(url,options());}catch{response=await fetch(url,options());}
    if(!response.ok){
      await response.body?.cancel().catch(()=>{});
      throw onHttpError?.(response.status)??new WorldError('제공처 응답이 지연되고 있어요. 잠시 뒤 다시 조회해 주세요.');
    }
    const reader=response.body?.getReader();if(!reader)throw new WorldError('빈 응답이에요.');
    const chunks:Uint8Array[]=[];let size=0;
    for(;;){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>8*1024*1024){await reader.cancel();throw new WorldError('조회 자료가 너무 커요.');}chunks.push(r.value);}
    const body=Buffer.concat(chunks).toString('utf8');return text?body:JSON.parse(body);
  }finally{fetching--;}
}
function bounds(req:Request):Bounds {const b=parseBounds(req.query.bbox);if(!b)throw new WorldError('조회 지역 좌표를 확인해 주세요.',400);return b;}
function safeUrl(value:unknown){try{const u=new URL(String(value));return u.protocol==='https:'&&!u.username&&!u.password?u.href:undefined;}catch{return undefined;}}
function response(items:WorldItem[],source:string,sourceUrl:string,message:string,extra:Partial<WorldResult>={}):WorldResult{return{items,at:new Date().toISOString(),source,sourceUrl,message,...extra};}
function scoped(items:WorldItem[],b:Bounds,max=300){const all=items.filter(p=>inBounds(p.lng,p.lat,b));return{items:all.slice(0,max),truncated:all.length>max};}

async function koreaWeatherGrid(bounds:Bounds, points:Position[]):Promise<WeatherGrid|null> {
  const [lng,lat]=points[4];
  const center=await kmaForecast(lat,lng);
  if(!center)return null;
  const now=Date.now();
  const times=[...center.hours.keys()].filter(time=>Date.parse(time)>=now-3600000&&Date.parse(time)<=now+24*3600000);
  if(!times.some(time=>kmaValue(center.hours.get(time)?.TMP,-80,65)!==null))return null;
  const forecasts:Awaited<ReturnType<typeof kmaForecast>>[]=[];
  for(let index=0;index<points.length;index+=3){
    forecasts.push(...await Promise.all(points.slice(index,index+3).map(([x,y],offset)=>index+offset===4?center:kmaForecast(y,x))));
  }
  const cells=points.map(([x,y],index)=>{
    const forecast=forecasts[index];
    const hours=times.map(time=>forecast?.issuedAt===center.issuedAt?forecast.hours.get(time):null);
    return {lng:x,lat:y,temperature:hours.map(values=>kmaValue(values?.TMP,-80,65)),
      wind:hours.map(values=>kmaValue(values?.WSD,0,150)),direction:hours.map(values=>kmaValue(values?.VEC,0,360)),
      rain:hours.map(values=>kmaRain(values?.PCP)),rainText:hours.map(values=>kmaRainRange(values?.PCP)),
      rainChance:hours.map(values=>kmaValue(values?.POP,0,100)),cloud:hours.map(values=>kmaSky(values?.SKY)?Number(values!.SKY):null)};
  });
  return {bounds,times,cells,at:new Date().toISOString(),source:KMA_FORECAST_SOURCE,sourceUrl:KMA_FORECAST_URL,
    development:false,cloudUnit:'sky',issuedAt:center.issuedAt,license:'공공누리 제1유형',licenseUrl:'https://www.kogl.or.kr/info/license.do'};
}

export async function weatherFor(b:Bounds):Promise<WeatherGrid>{
  if(!worldConfig().weather)throw new WorldError('날씨 서비스 연결 준비 중이에요.',503);
  if(b[2]-b[0]>12||b[3]-b[1]>12)throw new WorldError('날씨는 나라나 도시가 보이도록 확대해서 조회해 주세요.',400);
  const rounded:Bounds=[Math.floor(b[0]*4)/4,Math.floor(b[1]*4)/4,Math.ceil(b[2]*4)/4,Math.ceil(b[3]*4)/4];
  // A very close map must still have a non-zero forecast grid.
  if(rounded[2]<=rounded[0])rounded[2]=Math.min(180,rounded[0]+.25);
  if(rounded[3]<=rounded[1])rounded[3]=Math.min(85,rounded[1]+.25);
  const domestic=kmaForecastConfigured()&&inKmaForecastArea((rounded[1]+rounded[3])/2,(rounded[0]+rounded[2])/2);
  return cached('weather:'+domestic+':'+rounded.join(','),domestic?60000:15*60000,async()=>{
    const points:Position[]=[];
    for(let y=0;y<3;y++)for(let x=0;x<3;x++)points.push([rounded[0]+(rounded[2]-rounded[0])*x/2,rounded[1]+(rounded[3]-rounded[1])*y/2]);
    if(domestic){const korea=await koreaWeatherGrid(rounded,points);if(korea)return korea;}
    const forecasts: Awaited<ReturnType<typeof metForecast>>[]=[];
    for(let index=0;index<points.length;index+=2){
      forecasts.push(...await Promise.all(points.slice(index,index+2).map(([lng,lat])=>metForecast(lat,lng))));
    }
    const times=forecasts[4].timeseries.filter(t=>Date.parse(t.time)>=Date.now()-3600000&&Date.parse(t.time)<=Date.now()+24*3600000).map(t=>t.time);
    if(!times.length)throw new WorldError('현재 시간의 예보를 찾지 못했어요.');
    const cells=forecasts.map((point,index)=>{
      const byTime=new Map(point.timeseries.map(hour=>[hour.time,hour.data]));
      const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)?value:null;
      const field=(key:string)=>times.map(time=>number(byTime.get(time)?.instant?.details?.[key]));
      return {lng:points[index][0],lat:points[index][1],temperature:field('air_temperature'),
        wind:field('wind_speed'),direction:field('wind_from_direction'),cloud:field('cloud_area_fraction'),
        rain:times.map(time=>number(byTime.get(time)?.next_1_hours?.details?.precipitation_amount))};
    });
    return {bounds:rounded,times,cells,at:new Date().toISOString(),source:MET_SOURCE+' · 지역 격자 예보',sourceUrl:MET_SOURCE_URL,development:false,
      license:'CC BY 4.0',licenseUrl:'https://creativecommons.org/licenses/by/4.0/',
      ...(domestic?{notice:'기상청 자료를 받을 수 없어 MET Norway 예보를 보여 드려요.'}:{})};
  });
}

export async function cloudFrames(){return cached('clouds',10*60000,async()=>{
  const xml:string=await readUrl('https://nowcoast.noaa.gov/geoserver/satellite/wms?service=WMS&request=GetCapabilities',{},true);
  const layer=xml.split('<Name>global_longwave_imagery_mosaic</Name>')[1]?.split('</Layer>')[0];
  const values=layer?.match(/<Dimension[^>]*name="time"[^>]*>([^<]+)</)?.[1];
  const times=(values||'').split(',').map(t=>Date.parse(t)).filter(t=>Number.isFinite(t)&&t<=Date.now()+60000&&t>Date.now()-24*3600000).map(t=>new Date(t).toISOString());
  if(!times.length)throw new WorldError('최신 위성 구름 영상을 받지 못했어요.');
  return{times:times.slice(-12),at:new Date().toISOString(),source:'NOAA/NESDIS GMGSI · 적외선 위성 관측',sourceUrl:'https://nowcoast.noaa.gov/'};
});}

export async function hazardsFor(b:Bounds,kind:string):Promise<WorldResult>{
  if(!['earthquake','fire','storm'].includes(kind))throw new WorldError('재해 종류를 확인해 주세요.',400);
  if(kind==='earthquake'){
    const items=await cached<WorldItem[]>('earthquakes',5*60000,async()=>{
      const j=await readUrl('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson');
      if(!Array.isArray(j.features))throw new WorldError('지진 자료를 읽지 못했어요.');
      return j.features.filter((f:any)=>freshTime(f.properties?.time,Date.now(),7*86400000)).map((f:any)=>({id:String(f.id),name:`규모 ${f.properties.mag} · ${f.properties.place||'지진'}`,lng:f.geometry?.coordinates?.[0],lat:f.geometry?.coordinates?.[1],kind:'earthquake',at:new Date(f.properties.time).toISOString(),detail:`깊이 ${f.geometry?.coordinates?.[2]??'—'}km · 최근 7일 / 규모 2.5 이상`,url:safeUrl(f.properties.url)}));
    });return response([], 'USGS','https://earthquake.usgs.gov/','최근 7일 규모 2.5 이상 · 관측 위치',scoped(items,b));
  }
  const category=kind==='fire'?'wildfires':'severeStorms,floods,landslides,snow';
  const items=await cached<WorldItem[]>('eonet:'+kind,10*60000,async()=>{
    const j=await readUrl(`https://eonet.gsfc.nasa.gov/api/v3/events?status=open&days=30&limit=500&category=${category}`);
    if(!Array.isArray(j.events))throw new WorldError('재해 자료를 읽지 못했어요.');
    return j.events.filter((e:any)=>!e.closed).flatMap((e:any)=>{
      const g=[...(e.geometry||[])].sort((a:any,b:any)=>Date.parse(a.date)-Date.parse(b.date)).at(-1);
      if(!g||g.type!=='Point'||!validPosition(g.coordinates)||!freshTime(g.date,Date.now(),30*86400000))return[];
      return[{id:String(e.id),name:`${kind==='fire'?'산불':'기상재해'} · ${e.title}`,lng:g.coordinates[0],lat:g.coordinates[1],kind,at:g.date,detail:'NASA EONET 진행 중 목록 · 마지막 보고 위치. 현장 상황과 다를 수 있어요.',url:safeUrl(e.sources?.[0]?.url)}];
    });
  });return response([],'NASA EONET','https://eonet.gsfc.nasa.gov/',kind==='fire'?'최근 30일 갱신된 진행 중 산불 · 모든 화재를 포함하지 않아요.':'최근 30일 갱신된 폭풍·홍수 등 · 여행 참고 정보예요.',scoped(items,b));
}

async function aisShips(b:Bounds):Promise<WorldItem[]>{
  // A short regional subscription; no permanent global stream on the mobile app or server.
  return cached('ais:'+b.join(','),60000,()=>new Promise((resolve,reject)=>{
    const socket=new WebSocket('wss://stream.aisstream.io/v0/stream'),items=new Map<string,WorldItem>();let finished=false;
    const end=(error=false)=>{if(finished)return;finished=true;clearTimeout(timer);socket.close();if(error&&!items.size)reject(new WorldError('선박 제공처에 연결하지 못했어요.'));else resolve([...items.values()]);};
    const timer=setTimeout(()=>end(),12000);
    socket.onopen=()=>socket.send(JSON.stringify({APIKey:process.env.AISSTREAM_API_KEY,BoundingBoxes:[[[b[1],b[0]],[b[3],b[2]]]],FilterMessageTypes:['PositionReport']}));
    socket.onerror=()=>end(true);socket.onclose=()=>end();
    socket.onmessage=event=>{try{const j=JSON.parse(String(event.data));if(j.error||j.Error){end(true);return;}const p=j.Message?.PositionReport,m=j.MetaData,at=aisTime(m?.time_utc);if(!p||!freshTime(at))return;const id=String(p.UserID||m.MMSI);if(!items.has(id)&&items.size>=300)return;items.set(id,{id,name:String(m.ShipName||`선박 ${id}`).trim(),lat:p.Latitude,lng:p.Longitude,kind:'ship',at:new Date(at).toISOString(),heading:p.TrueHeading<360?p.TrueHeading:p.Cog,detail:`AIS 관측 · ${Number(p.Sog||0).toFixed(1)}kn`});}catch{/* malformed provider packet */}};
  }));
}
export async function marineFor(b:Bounds):Promise<WorldResult>{
  if(b[2]-b[0]>40||b[3]-b[1]>30)throw new WorldError('선박은 바다 지역을 확대해서 조회해 주세요.',400);
  const finland=b[0]<32&&b[2]>16&&b[1]<70&&b[3]>53;
  if(!finland&&!globalAisReady())return response([],'선박 수신 범위','https://www.digitraffic.fi/en/marine-traffic/','현재 연결 범위는 핀란드·발트해예요. 다른 해역은 AIS 서비스 연결이 필요해요.');
  if(!finland){const items=await aisShips(b);return response([],'AISStream','https://aisstream.io/','최근 15분 AIS · 수신되는 선박만 표시해요.',scoped(items,b));}
  const items=await cached<WorldItem[]>('finland-ships',60000,async()=>{
    const j=await readUrl(`https://meri.digitraffic.fi/api/ais/v1/locations?from=${Date.now()-15*60000}`);
    if(!Array.isArray(j.features))throw new WorldError('선박 자료를 읽지 못했어요.');
    return j.features.filter((f:any)=>freshTime(f.properties?.timestampExternal)).map((f:any)=>{const p=f.properties;return{id:String(p.mmsi),name:`선박 ${p.mmsi}`,lng:f.geometry.coordinates[0],lat:f.geometry.coordinates[1],kind:'ship',at:new Date(p.timestampExternal).toISOString(),heading:p.heading<360?p.heading:p.cog,detail:`속도 ${p.sog}kn · 최근 AIS 관측`};});
  });return response([],'Fintraffic / Digitraffic','https://www.digitraffic.fi/en/marine-traffic/','핀란드·발트해 수신 범위 · 최근 15분 AIS · 지역 필터 적용',{...scoped(items,b),license:'CC BY 4.0'});
}

async function seoulCall(path:string,query:Record<string,string>){
  if(!process.env.SEOUL_BUS_API_KEY)throw new WorldError('서울 버스 연결 준비 중이에요.');
  const u=new URL('https://ws.bus.go.kr/api/rest/'+path);u.search=new URLSearchParams({...query,serviceKey:process.env.SEOUL_BUS_API_KEY,resultType:'json'}).toString();
  const j=await readUrl(u.href);if(String(j.msgHeader?.headerCd)!=='0')throw new WorldError('서울 버스 제공처에서 자료를 받지 못했어요.');
  const list=j.msgBody?.itemList;return Array.isArray(list)?list:[];
}
async function tagoCall(operation:Parameters<typeof tagoRequestUrl>[0],params:Record<string,string>={}){
  const key=process.env.TAGO_BUS_API_KEY?.trim();
  if(!key)throw new WorldError('국토교통부 버스 API 연결을 기다리고 있어요.',503);
  try{
    return tagoRows(await readUrl(tagoRequestUrl(operation,key,params)));
  }catch(error){
    if(error instanceof WorldError&&error.status===429)throw error;
    throw new WorldError('국토교통부 버스 자료를 받지 못했어요. 잠시 뒤 다시 시도해 주세요.');
  }
}
const publicBusCities=()=>cached('tago-bus-cities',24*3600000,async()=>tagoCities((await tagoCall('cities')).rows));
async function publicBusRoutes(city:string,query:string){
  if(!validTagoCity(city)||!(/^[\d가-힣A-Za-z -]{1,15}$/).test(query))throw new WorldError('도시를 선택하고 버스 번호를 입력해 주세요.',400);
  return cached('tago-bus-routes:'+city+':'+query,60*60000,async()=>{
    const data=await tagoCall('routes',{cityCode:city,routeNo:query,pageNo:'1',numOfRows:'30'});
    return {routes:tagoRoutes(data.rows),truncated:data.total>data.rows.length};
  });
}
export async function transitFor(b:Bounds,region:string,route:string,live=false,city=''):Promise<WorldResult>{
  if(region==='capital-subway-stations'){
    if(b[2]-b[0]>.12||b[3]-b[1]>.12)throw new WorldError('지하철역은 좁은 지역을 선택해 주세요.',400);
    return stationsForLine('',b);
  }
  if(region==='korea-bus-stops'){
    if(b[2]-b[0]>.12||b[3]-b[1]>.12)throw new WorldError('정류장은 좁은 지역을 선택해 주세요.',400);
    return koreaBusStops(b);
  }
  if(region==='tago-bus'){
    if(!validTagoCity(city)||!validTagoRoute(route))throw new WorldError('도시와 버스 노선을 선택해 주세요.',400);
    const data=await cached('tago-bus-positions:'+city+':'+route,60*60000,async()=>{
      const value=await tagoCall('positions',{cityCode:city,routeId:route,pageNo:'1',numOfRows:'100'});
      const at=new Date().toISOString();
      return {items:tagoPositions(value.rows,city,route,at),at,truncated:value.total>value.rows.length};
    });
    const view=scoped(data.items,b);
    return response(view.items,'국토교통부 TAGO · 버스위치정보',TAGO_POSITION_SOURCE,
      view.items.length?'선택한 노선의 차량 GPS · 개별 차량의 관측 시각은 제공되지 않아요.':
      data.items.length?'현재 지도 범위 안에 표시할 버스가 없어요.':'현재 선택한 노선에 제공된 차량 위치가 없어요.',
      {at:data.at,truncated:data.truncated||view.truncated});
  }
  if(region==='seoul-subway'){
    if(!capitalSubwayLines.some(line=>line.name===route))throw new WorldError('조회할 지하철 호선을 선택해 주세요.',400);
    return subwayFor(route,b,live);
  }
  if(!['boston','finland','seoul'].includes(region))throw new WorldError('대중교통 지역을 선택해 주세요.',400);
  if(region==='seoul'){
    if(!process.env.SEOUL_BUS_API_KEY)return response([],'서울특별시 버스정보','https://data.seoul.go.kr/','서울 실시간 버스는 공공데이터 서비스 키 연결 후 볼 수 있어요.');
    if(!/^\d{9}$/.test(route))throw new WorldError('버스 번호를 검색하고 노선을 선택해 주세요.',400);
    const items=await cached<WorldItem[]>('seoul:'+route,30000,async()=>{
      const rows=await seoulCall('buspos/getBusPosByRtid',{busRouteId:route});
      return rows.map((p:any)=>({id:String(p.vehId),name:String(p.plainNo||'버스'),lng:Number(p.gpsX),lat:Number(p.gpsY),kind:'bus',at:new Date().toISOString(),detail:`선택 노선 · ${p.stopFlag==='1'?'정류소 정차':'운행 중'} · 조회 시각 (관측 시각 미제공)`}));
    });return response([],'서울특별시 버스정보','https://data.seoul.go.kr/','선택 노선의 최신 제공 위치',scoped(items,b));
  }
  const items=await cached<WorldItem[]>('transit:'+region,30000,async()=>{
    if(region==='finland'){
      const j=await readUrl('https://rata.digitraffic.fi/api/v1/train-locations/latest/');if(!Array.isArray(j))throw new WorldError('열차 자료를 읽지 못했어요.');
      return j.filter((p:any)=>freshTime(p.timestamp)).map((p:any)=>({id:String(p.trainNumber),name:`열차 ${p.trainNumber}`,lng:p.location.coordinates[0],lat:p.location.coordinates[1],kind:'train',at:p.timestamp,detail:`${p.speed}km/h · GPS 관측`}));
    }
    const j=await readUrl('https://api-v3.mbta.com/vehicles?include=route&page[limit]=500&filter[route_type]=0,1,2,3');if(!Array.isArray(j.data))throw new WorldError('대중교통 자료를 읽지 못했어요.');
    const routes=new Map((j.included||[]).filter((x:any)=>x.type==='route').map((x:any)=>[x.id,x.attributes]));
    return j.data.filter((v:any)=>freshTime(v.attributes.updated_at)).map((v:any)=>{const a=v.attributes,r:any=routes.get(v.relationships.route?.data?.id);return{id:String(v.id),name:`${r?.short_name||v.relationships.route?.data?.id||'대중교통'} · ${a.label}`,lng:a.longitude,lat:a.latitude,kind:r?.type===3?'bus':'train',at:a.updated_at,heading:a.bearing||0,detail:`${r?.long_name||''} · ${a.current_status==='STOPPED_AT'?'정차':'운행 중'}`};});
  });return response([],region==='finland'?'Fintraffic / Digitraffic':'MassDOT / MBTA',region==='finland'?'https://www.digitraffic.fi/en/railway-traffic/':'https://www.mbta.com/developers',region==='finland'?'핀란드 열차 · 최근 15분 관측 · 지역 필터 적용':'미국 보스턴 버스·지하철 · 제공 순서 최대 500대 조회 · 지역 필터 적용',{...scoped(items,b),...(region==='finland'?{license:'CC BY 4.0'}:{})});
}

export function routeRequest(body:any){
  if(!body||!Array.isArray(body.points)||body.points.length<2||body.points.length>7||!body.points.every(validPosition)||!['auto','pedestrian','bicycle'].includes(body.mode))throw new WorldError('출발·도착과 최대 5개의 경유지를 선택해 주세요.',400);
  const mode=body.mode as RouteMode,avoid=body.avoid||{};
  if(['tolls','highways','ferries'].some(k=>avoid[k]!==undefined&&typeof avoid[k]!=='boolean'))throw new WorldError('경로 옵션을 확인해 주세요.',400);
  const options:RouteOptions={tolls:mode==='auto'&&!!avoid.tolls,highways:mode==='auto'&&!!avoid.highways,ferries:!!avoid.ferries};
  return{points:body.points as Position[],mode,options};
}
export async function directionsFor(body:any):Promise<RouteResult>{
  const {points,mode,options}=routeRequest(body);
  const origin=routingOrigin();
  const config=worldConfig();
  if(!config.directions)throw new WorldError('길찾기 서비스 연결 준비 중이에요.');
  // Catch overseas points before requesting a Korea-only graph. Valhalla validates road coverage inside this extent.
  if(config.routingDomesticOnly&&points.some(([lng,lat])=>!inBounds(lng,lat,[124,32,132,39])))throw new WorldError('현재 국내 길찾기를 제공해요. 출발지·경유지·도착지를 국내에서 선택해 주세요.',422);
  const u=new URL('/route',origin||'https://valhalla1.openstreetmap.de');
  return cached('route:'+JSON.stringify({provider:u.origin,points,mode,options}),10*60000,async()=>{
    const costs:any={use_ferry:options.ferries?0:1};if(mode==='auto'){costs.use_tolls=options.tolls?0:1;costs.use_highways=options.highways?0:1;}
    const j=await readUrl(u.href,{
      method:'POST',
      headers:{'Content-Type':'application/json','X-Client-Id':origin?'oneworld-travel':'oneworld-travel-development'},
      body:JSON.stringify({locations:points.map(([lon,lat])=>({lat,lon,type:'break'})),costing:mode,costing_options:{[mode]:costs},directions_options:{units:'kilometers',language:'ko-KR'}}),
    },false,status=>status===400||status===422
      ?new WorldError('이 지점 사이의 이동 경로를 찾지 못했어요. 도로나 길 위의 지점을 선택해 주세요.',422)
      :new WorldError('길찾기 서버 응답이 지연되고 있어요. 잠시 뒤 다시 조회해 주세요.'));
    const trip=j.trip;if(!Array.isArray(trip?.legs)||!Number.isFinite(trip?.summary?.length)||!Number.isFinite(trip?.summary?.time))throw new WorldError('이 지점 사이의 이동 경로를 찾지 못했어요. 도로나 길 위의 지점을 선택해 주세요.',422);
    const coordinates:Position[]=[],steps:RouteResult['steps']=[];
    for(const leg of trip.legs){const shape=decodePolyline(leg.shape);coordinates.push(...(coordinates.length?shape.slice(1):shape));for(const m of leg.maneuvers||[])steps.push({text:String(m.instruction||'계속 이동'),distance:Number(m.length||0)*1000,location:shape[m.begin_shape_index||0]||shape[0]});}
    if(coordinates.length<2||coordinates.length>100000)throw new WorldError('경로가 너무 길거나 비어 있어요. 가까운 구간으로 나눠 주세요.',422);
    const warnings=['실시간 교통·폐쇄 도로를 반영하지 않는 예상 경로예요.'];if(options.tolls||options.highways||options.ferries)warnings.push('회피 옵션은 선호 조건이며, 도로 상황에 따라 포함될 수 있어요.');
    if(trip.summary.has_toll)warnings.push('유료 구간 포함');if(trip.summary.has_ferry)warnings.push('페리 구간 포함');if(trip.summary.has_highway)warnings.push('고속도로 구간 포함');
    return{coordinates,distance:trip.summary.length*1000,duration:trip.summary.time,steps,warnings,source:'Valhalla · © OpenStreetMap contributors',development:!origin};
  });
}

export function mountWorldTools(app:Express){
  const limits=new Map<string,{at:number;count:number}>();
  app.use('/api/v2/world',(req,res,next)=>{const now=Date.now(),key=req.ip||'local';let row=limits.get(key);if(!row||row.at+60000<now){if(limits.size>2000)for(const [k,v]of limits)if(v.at+60000<now)limits.delete(k);row={at:now,count:0};limits.set(key,row);}if(++row.count>90){res.status(429).json({error:'잠시 뒤 다시 조회해 주세요.'});return;}next();});
  const handler=(run:(req:Request)=>Promise<unknown>|unknown)=>async(req:Request,res:Response)=>{try{res.set('Cache-Control','no-store').json(await run(req));}catch(e){res.status(e instanceof WorldError?e.status:503).json({error:e instanceof WorldError?e.message:'자료를 불러오지 못했어요. 잠시 뒤 다시 조회해 주세요.'});}};
  app.get('/api/v2/world/config',handler(()=>worldConfig()));
  app.get('/api/v2/world/weather',handler(req=>weatherFor(bounds(req))));
  app.get('/api/v2/world/clouds',handler(()=>cloudFrames()));
  app.get('/api/v2/world/clouds/korea',handler(async()=>{
    if(!kmaSatelliteConfigured())throw new WorldError('한반도 위성 관측 연결 준비 중이에요.',503);
    try{return await koreaCloudFrames();}catch{throw new WorldError('한반도 위성 영상을 불러오지 못했어요.');}
  }));
  app.get('/api/v2/world/clouds/korea/:id',async(req,res)=>{
    try{
      const image=await koreaCloudImage(req.params.id);
      if(!image){res.sendStatus(404);return;}
      res.set('Cache-Control','public, max-age=300').set('X-Content-Type-Options','nosniff').type('png').send(image);
    }catch{res.set('Cache-Control','no-store').sendStatus(503);}
  });
  app.get('/api/v2/world/hazards',handler(req=>hazardsFor(bounds(req),String(req.query.kind||'earthquake'))));
  app.get('/api/v2/world/marine',handler(req=>marineFor(bounds(req))));
  app.get('/api/v2/world/transit',handler(req=>transitFor(bounds(req),String(req.query.region||''),String(req.query.route||''),req.query.live==='1',String(req.query.city||''))));
  app.get('/api/v2/world/transit/subway-lines', (_req,res)=>res.json({lines:capitalSubwayLines}));
  app.get('/api/v2/world/transit/tago/cities',handler(async()=>({cities:await publicBusCities()})));
  app.get('/api/v2/world/transit/tago/routes',handler(req=>publicBusRoutes(String(req.query.city||''),String(req.query.q||'').trim())));
  app.get('/api/v2/world/transit/routes',handler(req=>{const q=String(req.query.q||'');if(!/^[\d가-힣A-Za-z -]{1,15}$/.test(q))throw new WorldError('검색할 버스 번호를 적어 주세요.',400);return cached('seoul-routes:'+q,3600000,async()=>({routes:(await seoulCall('busRouteInfo/getBusRouteList',{strSrch:q})).slice(0,30).map((r:any)=>({id:String(r.busRouteId),name:String(r.busRouteNm),description:`${r.stStationNm} → ${r.edStationNm}`}))}));}));
  app.post('/api/v2/world/directions',handler(req=>directionsFor(req.body)));
}
