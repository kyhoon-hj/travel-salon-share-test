export const MET_SOURCE = 'MET Norway';
export const MET_SOURCE_URL = 'https://docs.api.met.no/doc/License.html';

type Details = Record<string, number | undefined>;
type Hour = { time: string; data: {
  instant?: {details?: Details};
  next_1_hours?: {summary?: {symbol_code?: string}; details?: Details};
  next_6_hours?: {summary?: {symbol_code?: string}; details?: Details};
}};
type Forecast = {timeseries: Hour[];meta?:{updated_at?:unknown}};
type CacheEntry = {data: Forecast; until: number; lastModified?: string};
const cache = new Map<string, CacheEntry>();
const pending = new Map<string, Promise<Forecast>>();
const retryAfter = new Map<string, number>();

export async function metForecast(lat: number, lng: number): Promise<Forecast> {
  const query = new URLSearchParams({lat:lat.toFixed(4),lon:lng.toFixed(4)});
  const key = query.toString();
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && hit.until > now) return hit.data;
  const running = pending.get(key);
  if (running) return running;
  for (const [point, until] of retryAfter) if (until <= now) retryAfter.delete(point);
  if (pending.size >= 10 || retryAfter.size >= 100 || (retryAfter.get(key) ?? 0) > now) throw Error('날씨 요청이 많아요.');
  if (!hit && cache.size >= 600) {
    for (const [point, entry] of cache) if (entry.until <= now) cache.delete(point);
    if (cache.size >= 600) throw Error('날씨 조회 지역이 많아요.');
  }
  const task = (async () => {
    const headers = new Headers({'User-Agent':'TravelSalon/0.1 (+https://github.com/jnmyhkim-art/one2)'});
    if (hit?.lastModified) headers.set('If-Modified-Since', hit.lastModified);
    const response = await fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?' + key, {
      headers, signal:AbortSignal.timeout(12000),
    });
    const expires = Date.parse(response.headers.get('expires') || '');
    const until = Math.max(Date.now()+3*3600000, Number.isFinite(expires)?expires:0);
    if (response.status===304 && hit) { cache.set(key,{...hit,until});return hit.data; }
    if (!response.ok) throw Error('MET Norway 예보를 받지 못했어요.');
    const {properties} = await response.json();
    if (!Array.isArray(properties?.timeseries)) throw Error('예보 자료 형식을 확인하지 못했어요.');
    cache.set(key, {data:properties,until,lastModified:response.headers.get('last-modified')||undefined});
    return properties as Forecast;
  })().catch(error=>{retryAfter.set(key,Date.now()+60000);throw error;}).finally(()=>pending.delete(key));
  pending.set(key,task);
  return task;
}

function describeSky(symbol: string) {
  const sky = /thunder/.test(symbol) ? '천둥·번개' : /sleet/.test(symbol) ? '진눈깨비'
    : /snow/.test(symbol) ? '눈' : /rain/.test(symbol) ? '비'
    : /clear/.test(symbol) ? '맑음' : /fair|partly/.test(symbol) ? '구름 조금'
    : /cloudy/.test(symbol) ? '흐림' : /fog/.test(symbol) ? '안개' : '시간별 예보';
  return sky;
}

function forecastUpdatedAt(forecast:Forecast|null) {
  const value=forecast?.meta?.updated_at;
  return typeof value==='string'&&Number.isFinite(Date.parse(value))?new Date(value).toISOString():undefined;
}

export function forecastSummary(forecast: Forecast, now = Date.now()) {
  const hour = forecast.timeseries.find(item => {
    const time = Date.parse(item.time);
    return time > now - 3600000 && time <= now + 3600000 && Number.isFinite(item.data.instant?.details?.air_temperature);
  });
  if (!hour) return null;
  return {temperature:hour.data.instant!.details!.air_temperature!, sky:describeSky(hour.data.next_1_hours?.summary?.symbol_code || ''), rainChance:null,
    time:hour.time, updatedAt:forecastUpdatedAt(forecast), source:MET_SOURCE+' · CC BY 4.0', sourceUrl:MET_SOURCE_URL};
}

export function metPointHours(forecast: Forecast | null) {
  const updatedAt=forecastUpdatedAt(forecast);
  return (forecast?.timeseries ?? []).flatMap(hour => {
    const temperature = hour.data.instant?.details?.air_temperature;
    if (typeof temperature !== 'number' || !Number.isFinite(temperature)) return [];
    const period = hour.data.next_1_hours ?? hour.data.next_6_hours;
    return [{time:hour.time, updatedAt, temperature, sky:describeSky(period?.summary?.symbol_code || ''),
      wind:hour.data.instant?.details?.wind_speed ?? null, rainChance:null,
      rain:period?.details?.precipitation_amount ?? null, rainHours:hour.data.next_1_hours ? 1 : 6,
      source:MET_SOURCE+' · CC BY 4.0', sourceUrl:MET_SOURCE_URL}];
  });
}
