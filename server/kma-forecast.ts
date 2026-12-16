import type { DiscoverData } from '../src/mobile/types.ts';

export const KMA_FORECAST_SOURCE = '기상청 동네예보';
export const KMA_FORECAST_URL = 'https://www.data.go.kr/data/15084084/openapi.do';
const endpoint = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst';
const hourMs = 3600000;
const cycles = [23, 20, 17, 14, 11, 8, 5, 2];
type Category = 'TMP' | 'WSD' | 'VEC' | 'SKY' | 'PTY' | 'POP' | 'PCP';
type Values = Partial<Record<Category, string>>;
type Forecast = { issuedAt: string; hours: Map<string, Values> };
type Row = { category: Category; fcstDate: string; fcstTime: string; fcstValue: string | number };
const cache = new Map<string, Forecast>();
const pending = new Map<string, Promise<Forecast | null>>();
const missing = new Map<string, number>();
let providerRetryAt = 0;
let currentIssue = '';

export const kmaForecastConfigured = () => !!process.env.KMA_FORECAST_API_KEY?.trim();

// This coarse service-area check avoids requesting Korean grids for worldwide views.
export function inKmaForecastArea(lat: number, lng: number) {
  return lat >= 33 && lat <= 38.65 && lng >= 124.5 && lng <= 132
    && (lng <= 129.9 || lat >= 36.8) && (lat >= 34.1 || lng <= 127);
}

export function kmaGrid(lat: number, lng: number) {
  const rad = Math.PI / 180;
  const radius = 6371.00877 / 5;
  const parallelA = Math.tan(Math.PI / 4 + 30 * rad / 2);
  const parallelB = Math.tan(Math.PI / 4 + 60 * rad / 2);
  const n = Math.log(Math.cos(30 * rad) / Math.cos(60 * rad)) / Math.log(parallelB / parallelA);
  const scale = Math.pow(parallelA, n) * Math.cos(30 * rad) / n;
  const distance = radius * scale / Math.pow(Math.tan(Math.PI / 4 + lat * rad / 2), n);
  const origin = radius * scale / Math.pow(Math.tan(Math.PI / 4 + 38 * rad / 2), n);
  const angle = (lng - 126) * rad * n;
  return { nx: Math.floor(distance * Math.sin(angle) + 43.5), ny: Math.floor(origin - distance * Math.cos(angle) + 136.5) };
}

export function kmaIssue(now: number) {
  // Published KST cycles can take a few minutes to reach the public gateway.
  const local = new Date(now + 9 * hourMs - 10 * 60000);
  const cycle = cycles.find(hour => hour <= local.getUTCHours());
  if (cycle === undefined) local.setUTCDate(local.getUTCDate() - 1);
  local.setUTCHours(cycle ?? 23, 0, 0, 0);
  const localIso = local.toISOString();
  return { date: localIso.slice(0, 10).replaceAll('-', ''), time: localIso.slice(11, 13) + '00', iso: new Date(+local - 9 * hourMs).toISOString() };
}

export function kmaValue(value: string | undefined, min: number, max: number) {
  if (!value || !/^-?\d+(?:\.\d+)?$/.test(value)) return null;
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

export function kmaRain(value: string | undefined) {
  if (value === '강수없음' || value === '강수 없음') return 0;
  return kmaValue(value?.replace(/\s*mm$/i, ''), 0, 300);
}

export function kmaRainRange(value: string | undefined) {
  return value && /^(?:\d+(?:\.\d+)?\s*mm\s*(?:미만|이상)|\d+(?:\.\d+)?\s*[~～-]\s*\d+(?:\.\d+)?\s*mm)$/i.test(value) ? value : null;
}

export function kmaSky(value: string | undefined) {
  return value === '1' ? '맑음' : value === '3' ? '구름 많음' : value === '4' ? '흐림' : null;
}

function normalize(rows: Row[], issuedAt: string): Forecast {
  const hours = new Map<string, Values>();
  for (const row of rows) {
    if (!row || !['TMP', 'WSD', 'VEC', 'SKY', 'PTY', 'POP', 'PCP'].includes(row.category)
      || !/^\d{8}$/.test(row.fcstDate) || !/^(?:[01]\d|2[0-3])00$/.test(row.fcstTime)) continue;
    const date = row.fcstDate;
    const time = Date.parse(date.slice(0, 4) + '-' + date.slice(4, 6) + '-' + date.slice(6) + 'T' + row.fcstTime.slice(0, 2) + ':00:00+09:00');
    if (!Number.isFinite(time)) continue;
    const iso = new Date(time).toISOString();
    const values = hours.get(iso) ?? {};
    values[row.category] = String(row.fcstValue ?? '').trim();
    hours.set(iso, values);
  }
  return { issuedAt, hours: new Map([...hours].sort(([a], [b]) => a.localeCompare(b))) };
}

export async function kmaForecast(lat: number, lng: number): Promise<Forecast | null> {
  if (!kmaForecastConfigured() || !inKmaForecastArea(lat, lng)) return null;
  const now = Date.now();
  const issue = kmaIssue(now);
  if (currentIssue !== issue.iso) {
    currentIssue = issue.iso;
    cache.clear();
    missing.clear();
  }
  const { nx, ny } = kmaGrid(lat, lng);
  const key = [issue.iso, nx, ny].join(':');
  const hit = cache.get(key);
  if (hit) return hit;
  const running = pending.get(key);
  if (running) return running;
  if (providerRetryAt > now || (missing.get(key) ?? 0) > now || pending.size >= 6) return null;
  const task = (async () => {
    // Public Data Portal issues both encoded and decoded copies of the same key.
    const secret = process.env.KMA_FORECAST_API_KEY!.trim();
    const serviceKey = /%[a-f0-9]{2}/i.test(secret) ? decodeURIComponent(secret) : secret;
    const query = new URLSearchParams({ serviceKey, base_date: issue.date, base_time: issue.time, nx: String(nx), ny: String(ny), pageNo: '1', numOfRows: '520', dataType: 'JSON' });
    const response = await fetch(endpoint + '?' + query, { redirect: 'error', signal: AbortSignal.timeout(4500) });
    if (!response.ok) throw Error('KMA_FORECAST_UNAVAILABLE');
    const { response: payload } = await response.json();
    if (String(payload?.header?.resultCode) === '03') return null;
    if (!['00', '0'].includes(String(payload?.header?.resultCode)) || !Array.isArray(payload?.body?.items?.item)) throw Error('KMA_FORECAST_UNAVAILABLE');
    const forecast = normalize(payload.body.items.item, issue.iso);
    const hasTemperature = [...forecast.hours.values()].some(values => kmaValue(values.TMP, -80, 65) !== null);
    return hasTemperature ? forecast : null;
  })().catch(() => { providerRetryAt = Date.now() + 60000; return null; }).then(forecast => {
    if (currentIssue === issue.iso) {
      if (forecast) {
        if (cache.size >= 500) cache.delete(cache.keys().next().value!);
        cache.set(key, forecast);
      } else {
        if (missing.size >= 500) missing.delete(missing.keys().next().value!);
        missing.set(key, Date.now() + 60000);
      }
    }
    return forecast;
  }).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

export function kmaSummary(forecast: Forecast | null, now = Date.now()): DiscoverData['weather'] {
  if (!forecast) return null;
  for (const [time, values] of forecast.hours) {
    const delta = Date.parse(time) - now;
    const temperature = kmaValue(values.TMP, -80, 65);
    if (delta <= -hourMs || delta > hourMs || temperature === null) continue;
    return kmaWeatherHour(time, values, temperature, forecast.issuedAt);
  }
  return null;
}

function kmaWeatherHour(time: string, values: Values, temperature: number, updatedAt:string) {
  const sky = ({ '1': '비', '2': '비·눈', '3': '눈', '4': '소나기' } as Record<string, string>)[values.PTY || ''] ?? kmaSky(values.SKY) ?? '시간별 예보';
  return { temperature, sky, rainChance: kmaValue(values.POP, 0, 100), time, updatedAt, source: KMA_FORECAST_SOURCE + ' · 공공누리 제1유형', sourceUrl: KMA_FORECAST_URL };
}

export function kmaPointHours(forecast: Forecast | null) {
  if(!forecast)return [];
  return [...forecast.hours].flatMap(([time, values]) => {
    const temperature = kmaValue(values.TMP, -80, 65);
    return temperature === null ? [] : [{...kmaWeatherHour(time, values, temperature, forecast.issuedAt), wind:kmaValue(values.WSD, 0, 150), rain:kmaRain(values.PCP), rainHours:1}];
  });
}
