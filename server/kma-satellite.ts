const base = 'https://apihub.kma.go.kr/api/typ01/url/';
const hourMs = 3600000;
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const source = '기상청 천리안 2A · 한반도 적외 관측';
const sourceUrl = 'https://apihub.kma.go.kr/apiList.do?seqApi=6';
const frames = new Map<string, Buffer>();
const advertised = new Map<string, number>();
const pendingImages = new Map<string, Promise<Buffer>>();
const failedImages = new Map<string, number>();
type List = { frames: { id: string; at: string }[]; source: string; sourceUrl: string };
let list: { value: List; until: number } | null = null;
let pendingList: Promise<List> | null = null;
let retryListAt = 0;

export const kmaSatelliteConfigured = () => !!process.env.KMA_SATELLITE_API_KEY?.trim();

function utcDate(time: number) {
  return new Date(time).toISOString().slice(0, 10).replaceAll('-', '');
}

export function parseSatelliteFrames(body: string, day: string, now: number) {
  const distinct = new Map<string, string>();
  for (const row of body.split(/\r?\n/)) {
    const id = row.trim().match(/^gk2a_ami_le1b_ir105_ko020lc_(\d{12})(?:\.srv)?\.png(?:\s*,|\s*$)/i)?.[1];
    if (!id?.startsWith(day)) continue;
    const date = id.slice(0, 4) + '-' + id.slice(4, 6) + '-' + id.slice(6, 8);
    const time = Date.parse(date + 'T' + id.slice(8, 10) + ':' + id.slice(10) + ':00Z');
    if (Number.isFinite(time) && time >= now - 3 * hourMs && time <= now) distinct.set(id, new Date(time).toISOString());
  }
  return [...distinct].map(([id, at]) => ({ id, at }));
}

async function satelliteFile(path: string, parameters: Record<string, string>, limit: number) {
  const authKey = process.env.KMA_SATELLITE_API_KEY?.trim();
  if (!authKey) throw Error('KMA_SATELLITE_NOT_CONFIGURED');
  const query = new URLSearchParams({ lvl: 'l1b', area: 'ko', ...parameters, authKey });
  const response = await fetch(base + path + '?' + query, { redirect: 'error', signal: AbortSignal.timeout(8500) });
  if (!response.ok || !response.body) throw Error('KMA_SATELLITE_UNAVAILABLE');
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let length = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    length += chunk.value.length;
    if (length > limit) {
      await reader.cancel();
      throw Error('KMA_SATELLITE_SIZE');
    }
    chunks.push(chunk.value);
  }
  return Buffer.concat(chunks, length);
}

export async function koreaCloudFrames(): Promise<List> {
  const now = Date.now();
  if (!kmaSatelliteConfigured()) throw Error('KMA_SATELLITE_NOT_CONFIGURED');
  if (list && list.until > now) return list.value;
  if (pendingList) return pendingList;
  if (retryListAt > now) throw Error('KMA_SATELLITE_UNAVAILABLE');
  pendingList = (async () => {
    const today = utcDate(now);
    const earlier = utcDate(now - 3 * hourMs);
    const days = earlier === today ? [today] : [today, earlier];
    const daysResults = await Promise.allSettled(days.map(async tm => {
      const data = await satelliteFile('sat_file_data_list.php', { type: 'img', chn: 'ir105', tm }, 128 * 1024);
      return parseSatelliteFrames(data.toString('utf8'), tm, now);
    }));
    const sorted = daysResults.flatMap(day => day.status === 'fulfilled' ? day.value : []).sort((a, b) => b.id.localeCompare(a.id));
    const selected: List['frames'] = [];
    for (const frame of sorted) {
      if (selected.length && Date.parse(selected.at(-1)!.at) - Date.parse(frame.at) < 10 * 60000) continue;
      selected.push(frame);
      if (selected.length === 8) break;
    }
    if (!selected.length) throw Error('KMA_SATELLITE_EMPTY');
    const value = { frames: selected.reverse(), source, sourceUrl };
    for (const [id, observed] of advertised) if (observed < now - 3 * hourMs) advertised.delete(id);
    for (const frame of value.frames) advertised.set(frame.id, Date.parse(frame.at));
    list = { value, until: now + 5 * 60000 };
    for (const [id, until] of failedImages) if (until <= now) failedImages.delete(id);
    return value;
  })().catch(error => { retryListAt = Date.now() + 60000; throw error; }).finally(() => { pendingList = null; });
  return pendingList;
}

export async function koreaCloudImage(id: string): Promise<Buffer | null> {
  const observed = advertised.get(id);
  if (!kmaSatelliteConfigured() || observed === undefined || observed < Date.now() - 3 * hourMs) return null;
  const ready = frames.get(id);
  if (ready) return ready;
  const running = pendingImages.get(id);
  if (running) return running;
  if (pendingImages.size >= 2 || (failedImages.get(id) ?? 0) > Date.now()) throw Error('KMA_SATELLITE_UNAVAILABLE');
  const task = satelliteFile('sat_file_img_down.php', { data: 'ir105', tm: id }, 3 * 1024 * 1024).then(image => {
    if (!image.subarray(0, 8).equals(pngSignature)) throw Error('KMA_SATELLITE_BAD_IMAGE');
    if (frames.size >= 8) frames.delete(frames.keys().next().value!);
    frames.set(id, image);
    return image;
  }).catch(error => { failedImages.set(id, Date.now() + 30000); throw error; }).finally(() => pendingImages.delete(id));
  pendingImages.set(id, task);
  return task;
}
