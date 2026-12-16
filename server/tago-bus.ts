import type { WorldItem } from '../src/mobile/worldData.ts';

export const TAGO_ROUTE_SOURCE = 'https://www.data.go.kr/data/15098529/openapi.do';
export const TAGO_POSITION_SOURCE = 'https://www.data.go.kr/data/15098533/openapi.do';
const gateway = 'https://apis.data.go.kr/1613000/';
const operations = {
  cities: 'BusLcInfoInqireService/getCtyCodeList',
  routes: 'BusRouteInfoInqireService/getRouteNoList',
  positions: 'BusLcInfoInqireService/getRouteAcctoBusLcList',
} as const;

type Row = Record<string, unknown>;
type Payload = {
  response?: { header?: {resultCode?:unknown}; body?: {items?: {item?:unknown}|string;totalCount?:unknown} };
  OpenAPI_ServiceResponse?: {cmmMsgHeader?:{returnReasonCode?:unknown}};
};
export type TagoCity = {code:string;name:string};
export type TagoRoute = {id:string;name:string;description:string};

function field(value:unknown,max=90) {
  return typeof value==='string'||typeof value==='number'?String(value).trim().slice(0,max):'';
}
export function tagoConfigured() { return Boolean(process.env.TAGO_BUS_API_KEY?.trim()); }
export function validTagoCity(value:string) { return /^\d{1,9}$/.test(value); }
export function validTagoRoute(value:string) { return /^[a-zA-Z0-9_-]{1,30}$/.test(value); }

export function tagoRequestUrl(operation:keyof typeof operations,key:string,params:Record<string,string>={}) {
  const url=new URL(operations[operation],gateway);
  // data.go.kr displays both a decoded key and a percent-encoded representation.
  const decoded=key.includes('%')?decodeURIComponent(key):key;
  url.search=new URLSearchParams({...params, serviceKey:decoded, _type:'json'}).toString();
  return url.href;
}
export function tagoRows(payload:Payload) {
  const header=payload?.response?.header;
  const code=String(header?.resultCode??payload?.OpenAPI_ServiceResponse?.cmmMsgHeader?.returnReasonCode??'');
  if(code==='03'||code==='3')return {rows:[] as Row[],total:0};
  if(code!=='00'&&code!=='0')throw Error('TAGO_RESPONSE');
  const body=payload.response?.body;
  const items=typeof body?.items==='object'?body.items?.item:undefined;
  const rows=(Array.isArray(items)?items:[items]).filter((row):row is Row=>!!row&&typeof row==='object'&&!Array.isArray(row));
  const total=Number(body?.totalCount);
  return {rows,total:Number.isSafeInteger(total)&&total>=rows.length?total:rows.length};
}
export function tagoCities(rows:Row[]):TagoCity[] {
  const cities=new Map<string,TagoCity>();
  for(const row of rows){
    const code=field(row.citycode,10),name=field(row.cityname);
    if(validTagoCity(code)&&name)cities.set(code,{code,name});
  }
  return [...cities.values()].sort((a,b)=>a.name.localeCompare(b.name,'ko'));
}
export function tagoRoutes(rows:Row[]):TagoRoute[] {
  const routes=new Map<string,TagoRoute>();
  for(const row of rows){
    const id=field(row.routeid,31),name=field(row.routeno,40);
    if(!validTagoRoute(id)||!name)continue;
    const ends=[field(row.startnodenm),field(row.endnodenm)].filter(Boolean).join(' → ');
    routes.set(id,{id,name,description:[field(row.routetp),ends].filter(Boolean).join(' · ')});
  }
  return [...routes.values()];
}
export function tagoPositions(rows:Row[],city:string,route:string,at:string):WorldItem[] {
  const buses=new Map<string,WorldItem>();
  for(const row of rows){
    const lat=Number(row.gpslati),lng=Number(row.gpslong);
    if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<32||lat>40||lng<123||lng>133)continue;
    const vehicle=field(row.vehicleno,24),routeNumber=field(row.routenm,40);
    // Vehicle IDs, when present, remain stable across refreshes.
    const id='tago-'+city+'-'+route+'-'+(vehicle||[field(row.nodeord),lat,lng].join('-'));
    const detail=[field(row.routetp),field(row.nodenm),'TAGO가 제공한 차량 GPS 위치'].filter(Boolean).join(' · ');
    buses.set(id,{id,name:[routeNumber?routeNumber+'번 버스':'버스',vehicle].filter(Boolean).join(' · '),
      lng,lat,kind:'bus',at,timeKind:'retrieved',detail});
  }
  return [...buses.values()];
}
