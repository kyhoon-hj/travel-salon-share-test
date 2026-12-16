import {kmaForecast, kmaPointHours} from './kma-forecast.ts';
import {metForecast, metPointHours} from './public-weather.ts';
import type {PointWeatherHour} from '../src/mobile/pointWeatherTypes.ts';

export function parseForecastPoint(lat: unknown, lng: unknown) {
  if (typeof lat !== 'string' || !lat.trim() || typeof lng !== 'string' || !lng.trim()) return null;
  const latitude = Number(lat), longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>85 || Math.abs(longitude)>180) return null;
  // Group repeated requests for the same area without sending exact GPS coordinates upstream.
  return {lat:Math.round(latitude*100)/100, lng:Math.round(longitude*100)/100};
}

export async function getPointWeather(lat: number, lng: number, now = Date.now()) {
  const [met, kma] = await Promise.all([metForecast(lat,lng).catch(()=>null), kmaForecast(lat,lng)]);
  const hours = new Map<number,PointWeatherHour>();
  const firstHour = Math.floor(now/3600000)*3600000;
  for (const hour of [...metPointHours(met), ...kmaPointHours(kma)]) {
    const stamp = Date.parse(hour.time);
    if (stamp >= firstHour && stamp < now+7*86400000) hours.set(stamp,hour);
  }
  return [...hours].sort(([a],[b])=>a-b).map(([,hour])=>hour);
}
