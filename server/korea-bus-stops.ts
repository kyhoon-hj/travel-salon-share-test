import { readFile } from 'node:fs/promises';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { inBounds, type Bounds, type WorldResult } from '../src/mobile/worldData.ts';

type Stop = [id: string, name: string, lng: number, lat: number, city: string, ars: string];
type Index = { sourceDate: string; cells: Map<string, Stop[]> };
const dataset = new URL('./data/korea-bus-stops.json.gz', import.meta.url);
const sourceUrl = 'https://www.data.go.kr/data/15067528/fileData.do';
const topis = 'https://topis.seoul.go.kr/map/openBusMap.do';
const decompress = promisify(gunzip);
const cell = (value: number) => Math.floor(value * 20);
let index: Promise<Index> | undefined;

function loadIndex() {
  return index ??= (async () => {
    const json = await decompress(await readFile(dataset));
    const { sourceDate, stops } = JSON.parse(json.toString('utf8')) as { sourceDate: string; stops: Stop[] };
    const cells = new Map<string, Stop[]>();
    for (const stop of stops) {
      const key = cell(stop[2]) + ':' + cell(stop[3]);
      const bucket = cells.get(key);
      if (bucket) bucket.push(stop);
      else cells.set(key, [stop]);
    }
    return { sourceDate, cells };
  })().catch(error => { index = undefined; throw error; });
}

export async function koreaBusStops(bounds: Bounds): Promise<WorldResult> {
  const [west, south, east, north] = bounds;
  const { sourceDate, cells } = await loadIndex();
  const centerLng = (west + east) / 2, centerLat = (south + north) / 2;
  const lngWeight = Math.cos(centerLat * Math.PI / 180) ** 2;
  const distance = (stop: Stop) => (stop[2] - centerLng) ** 2 * lngWeight + (stop[3] - centerLat) ** 2;
  const matches: Stop[] = [];
  for (let x = cell(west); x <= cell(east); x++) {
    for (let y = cell(south); y <= cell(north); y++) {
      const stops = cells.get(x + ':' + y);
      if (stops) matches.push(...stops.filter(stop => inBounds(stop[2], stop[3], bounds)));
    }
  }
  matches.sort((a, b) => distance(a) - distance(b));
  const limit = 40;
  const items = matches.slice(0, limit).map(([id, name, lng, lat, city, ars]) => ({
    id: 'kr-stop:' + city + ':' + id,
    name, lng, lat, kind: 'bus-stop', at: sourceDate + 'T00:00:00+09:00',
    detail: [city, '정류장 번호 ' + (ars || id)].filter(Boolean).join(' · '),
    ...(city.startsWith('서울') ? { url: topis } : {}),
  }));
  return { items, at: new Date().toISOString(), source: '국토교통부 · 전국 버스정류장 위치', sourceUrl, sourceDate,
    message: items.length ? '정류장 위치 자료 · 기준 ' + sourceDate : '이 지도 주변의 버스 정류장을 찾지 못했어요.',
    truncated: matches.length > limit };
}
