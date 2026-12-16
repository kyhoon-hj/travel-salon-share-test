import type { FeatureCollection, Point } from 'geojson';
import { validCoord, type Moment, type RoadCamera } from './types.ts';

/** Coordinates only go to the in-process map worker, never a remote geocoding API. */
export function mapPoints(items: (Moment | RoadCamera)[]): FeatureCollection<Point, { id: string }> {
  const seen = new Set<string>();
  return { type: 'FeatureCollection', features: items.filter(item => {
    if (!validCoord(item.lat, item.lng) || seen.has(item.id)) return false;
    seen.add(item.id); return true;
  }).map(item => ({ type: 'Feature', properties: { id: item.id }, geometry: { type: 'Point', coordinates: [item.lng!, item.lat!] } })) };
}
