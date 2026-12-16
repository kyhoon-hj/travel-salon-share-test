import exifr from 'exifr';
import { haversineDistanceKm } from './geo';
export { haversineDistanceKm } from './geo';
import type { Place } from '../types/world';

export interface ParsedPhotoMetadata {
  lat: number | null;
  lng: number | null;
  elevation: number | null;
  hasExifGps: boolean;
  takenAt: string | null;
  cameraModel: string | null;
  exifIso: number | null;
  exifAperture: string | null;
  exifFocalLength: string | null;
}

export async function parsePhotoExif(file: File): Promise<ParsedPhotoMetadata> {
  const empty: ParsedPhotoMetadata = {
    lat: null,
    lng: null,
    elevation: null,
    hasExifGps: false,
    takenAt: null,
    cameraModel: null,
    exifIso: null,
    exifAperture: null,
    exifFocalLength: null,
  };

  try {
    const [gps, tags] = await Promise.all([
      exifr.gps(file).catch(() => null),
      exifr
        .parse(file, [
          'DateTimeOriginal',
          'CreateDate',
          'Make',
          'Model',
          'ISO',
          'FNumber',
          'FocalLength',
          'GPSAltitude',
        ])
        .catch(() => null),
    ]);

    const lat = gps && typeof gps.latitude === 'number' && Number.isFinite(gps.latitude) ? gps.latitude : null;
    const lng = gps && typeof gps.longitude === 'number' && Number.isFinite(gps.longitude) ? gps.longitude : null;
    const hasExifGps = lat !== null && lng !== null;

    let takenAt: string | null = null;
    const rawDate = tags?.DateTimeOriginal || tags?.CreateDate;
    if (rawDate instanceof Date && !Number.isNaN(rawDate.getTime())) {
      takenAt = rawDate.toISOString();
    } else if (typeof rawDate === 'string') {
      const d = new Date(rawDate);
      if (!Number.isNaN(d.getTime())) takenAt = d.toISOString();
    }

    const make = typeof tags?.Make === 'string' ? tags.Make.trim() : '';
    const model = typeof tags?.Model === 'string' ? tags.Model.trim() : '';
    const cameraModel = model
      ? model.toLowerCase().startsWith(make.toLowerCase())
        ? model
        : `${make} ${model}`.trim()
      : make || null;

    const exifIso = typeof tags?.ISO === 'number' ? Math.round(tags.ISO) : null;
    const exifAperture = typeof tags?.FNumber === 'number' ? `f/${tags.FNumber.toFixed(1)}` : null;
    const exifFocalLength = typeof tags?.FocalLength === 'number' ? `${Math.round(tags.FocalLength)}mm` : null;
    const elevation =
      typeof tags?.GPSAltitude === 'number' && Number.isFinite(tags.GPSAltitude)
        ? Math.round(tags.GPSAltitude)
        : null;

    return {
      lat,
      lng,
      elevation,
      hasExifGps,
      takenAt,
      cameraModel,
      exifIso,
      exifAperture,
      exifFocalLength,
    };
  } catch {
    return empty;
  }
}

export function formatCoordinates(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir} · ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export function formatKoreanDate(isoString: string | null): string {
  if (!isoString) return '날짜 정보 없음';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '날짜 정보 없음';
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function findNearestPlace(lat: number, lng: number, places: Place[]): { place: Place; distanceKm: number } | null {
  if (places.length === 0) return null;
  let best = places[0];
  let bestDist = Infinity;
  for (const p of places) {
    const d = haversineDistanceKm(lat, lng, p.lat, p.lng);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return { place: best, distanceKm: bestDist };
}

