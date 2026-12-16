import { forecastSummary, metForecast } from './public-weather.ts';
import { kmaForecast, kmaSummary } from './kma-forecast.ts';
import type { DiscoverData } from '../src/mobile/types.ts';
import { REGIONS, validCoord } from '../src/mobile/types.ts';
import { readFileSync } from 'node:fs';
import {findEventArea} from './event-boundaries.ts';

const festivalDetails = JSON.parse(readFileSync(new URL('./data/festival-descriptions.json',import.meta.url),'utf8')) as Record<string,{startDate:string;endDate:string;url:string;description:string}>;
function festivalImage(value:unknown) {
  const link = safeLink(value);
  if (!link) return undefined;
  const url = new URL(link);
  if (url.protocol!=='https:' || url.hostname!=='tong.visitkorea.or.kr' || !/^\/cms\/resource\/[\d/]+_image[\d_]+\.(?:jpg|jpeg|png|webp)$/i.test(url.pathname)) return undefined;
  return url.origin+url.pathname;
}

// The existing radar service owns provider credentials. Its access cookie stays on this server.
const cache = new Map<string, { at: number; value: any }>();
const pending = new Map<string, Promise<any>>();
let lastEventSchedule:{value:any;at:number}|undefined;
let cookie = '';
let authenticating: Promise<void> | null = null;
const origin = () => process.env.RADAR_ORIGIN || 'https://dongne-radar.yhkim82.chatgpt.site';
async function authenticate() {
  if (!authenticating) authenticating = (async () => {
    if (!process.env.RADAR_TEST_ACCESS_CODE) throw Error('RADAR_ACCESS_NOT_CONFIGURED');
    const response = await fetch(`${origin()}/api/test-access`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin() },
      body: JSON.stringify({ code: process.env.RADAR_TEST_ACCESS_CODE }), signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw Error('RADAR_ACCESS_UNAVAILABLE');
    cookie = response.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
  })().finally(() => { authenticating = null; });
  await authenticating;
}
async function radar(path: string, ttl = 60000) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < ttl) return hit.value;
  if (pending.has(path)) return pending.get(path);
  const task = (async () => {
    if (!cookie) await authenticate();
    let response = await fetch(origin() + path, { headers: { Cookie: cookie }, signal: AbortSignal.timeout(25000) });
    if (response.status === 401) { await authenticate(); response = await fetch(origin() + path, { headers: { Cookie: cookie }, signal: AbortSignal.timeout(25000) }); }
    if (!response.ok) throw Error('RADAR_UPSTREAM_UNAVAILABLE');
    const value = await response.json();
    cache.set(path, { at: Date.now(), value });
    return value;
  })().finally(() => pending.delete(path));
  pending.set(path, task);
  return task;
}
export function safeLink(value: unknown): string {
  try { const u = new URL(String(value)); return ['https:', 'http:'].includes(u.protocol) && !u.username && !u.password ? u.href : ''; } catch { return ''; }
}
const supportedSchedule=(events:any)=>events?.mode==='live'&&Array.isArray(events.items)&&events.provider?.state!=='error';

async function getEventSchedule() {
  const path='/api/events';
  try {
    const value=await radar(path,5*60000);
    const hit=cache.get(path);
    if(supportedSchedule(value)&&hit){
      lastEventSchedule=hit;
      return {snapshot:hit,status:'ready' as const};
    }
  } catch { /* A previous successful schedule may still be available. */ }
  if(lastEventSchedule&&Date.now()-lastEventSchedule.at<=6*3600000)return {snapshot:lastEventSchedule,status:'stale' as const};
  return {status:'unavailable' as const};
}

function validEventDates(start:unknown,end:unknown,today:string) {
  const date=(value:unknown):value is string=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&
    Number.isFinite(Date.parse(value))&&new Date(value).toISOString().slice(0,10)===value;
  return date(start)&&date(end)&&start<=end&&end>=today;
}
export function normalizeDiscover(region: string, events: any, weather: any, traffic: any, now = Date.now()): DiscoverData {
  const model = weather?.models?.find((m: any) => m.id === 'kma-forecast' && m.state === 'ok') ?? weather?.models?.find((m: any) => m.state === 'ok');
  // Do not present an expired forecast as current conditions.
  const hour = model?.hours?.find((h: any) => typeof h.time === 'number' && h.time * 1000 >= now - 3600000 && h.time * 1000 <= now + 3600000 && Number.isFinite(h.temperature));
  const today = new Date(now + 9 * 3600000).toISOString().slice(0, 10);
  return {
    region, fetchedAt: new Date(now).toISOString(),
    weather: hour ? { temperature: hour.temperature, sky: hour.sky || '예보', rainChance: hour.rainChance ?? null, time: new Date(hour.time * 1000).toISOString(), source: model.name, sourceUrl: safeLink(model.sourceUrl) } : null,
    weatherMessage: hour ? '' : '날씨를 잠시 불러오지 못했어요.',
    eventStatus:supportedSchedule(events)?'ready':'unavailable',
    events: (supportedSchedule(events) ? events.items : []).filter((e: any) => e&&['tourapi', 'seoul'].includes(e.source) && validEventDates(e.startDate,e.endDate,today)).slice(0, 300).map((e: any) => {
      const detail = festivalDetails[e.id];
      const currentDetail = detail?.startDate===e.startDate && detail?.endDate===e.endDate ? detail : undefined;
      const license = e.image?.license;
      const imageUrl = license==='Type1' || license==='Type3' ? festivalImage(e.image?.url) : undefined;
      const located=validCoord(e.lat,e.lng);
      return {id:String(e.id),title:String(e.title),place:typeof e.place==='string'?e.place:'',startDate:e.startDate,endDate:e.endDate,
        lat:located?e.lat:null,lng:located?e.lng:null,area:located?findEventArea(e.lat,e.lng):undefined,url:currentDetail?.url || safeLink(e.url),source:e.source==='tourapi'?'한국관광공사':'서울시',
        description:currentDetail?.description,
        ...(imageUrl?{imageUrl,thumbnailUrl:festivalImage(e.image?.thumbnailUrl),imageCredit:'한국관광공사 TourAPI',imageLicenseUrl:`https://www.kogl.or.kr/info/license${license}.do`}:{})};
    }),
    eventMessage: supportedSchedule(events) ? '현재 제공된 행사 일정이 없어요.' : '행사 제공처 연결이 지연되고 있어요. 잠시 후 다시 확인해 주세요.',
    roads: (traffic?.mode === 'live' && Array.isArray(traffic.items) ? traffic.items : []).filter((r: any) => !r.demo).slice(0, 30).map((r: any) => ({ id: String(r.id), name: String(r.name), speed: typeof r.speed === 'number' && Number.isFinite(r.speed) ? r.speed : null, time: r.sourceUpdatedAt || r.fetchedAt || null, stale: !Number.isFinite(Date.parse(r.sourceUpdatedAt || r.fetchedAt)) || now - Date.parse(r.sourceUpdatedAt || r.fetchedAt) > 15 * 60000 })),
    trafficMessage: traffic?.its?.readOnly ? 'ITS 저장 자료 · 현재 도로 상황은 공식 지도에서 확인해 주세요.' : '제공된 도로 구간만 표시해요.',
  };
}
export async function getDiscover(region: string, point?: {lat:number;lng:number}, eventsOnly = false) {
  const center = region==='map'?point:REGIONS.find(r=>r.id===region);
  if(region!=='map'&&!center)throw Error('INVALID_REGION');
  // Reuse forecasts across nearby map views while preserving the exact point for the district lookup.
  const weatherPoint=center&&region==='map'?{lat:Math.round(center.lat*10)/10,lng:Math.round(center.lng*10)/10}:center;
  const weatherRequest = weatherPoint&&!eventsOnly
    ? kmaForecast(weatherPoint.lat,weatherPoint.lng).then(kmaSummary).then(summary=>summary ?? metForecast(weatherPoint.lat,weatherPoint.lng).then(forecast=>forecastSummary(forecast))).catch(()=>null)
    : Promise.resolve(null);
  const [schedule,weather,traffic] = await Promise.all([
    getEventSchedule(),
    weatherRequest,
    region==='map'?Promise.resolve(null):radar(`/api/traffic?region=${region}&mode=live`).catch(()=>null),
  ]);
  return {
    ...normalizeDiscover(region,schedule.snapshot?.value,null,traffic),
    eventStatus:schedule.status,
    eventArea:center?findEventArea(center.lat,center.lng):undefined,
    scheduleSnapshotAt:schedule.snapshot?new Date(schedule.snapshot.at).toISOString():undefined,
    weather,
    weatherMessage:weather?'':center?'날씨를 잠시 불러오지 못했어요.':'지도에서 위치를 골라 예보를 확인해 주세요.',
    ...(region==='map'?{trafficMessage:'이 지도 위치의 저장된 도로 자료가 없어요.'}:{}),
  };
}
