import { useCallback, useEffect, useRef, useState } from 'react';
import type { Moment } from './types';

type GalleryStatus = {
  state: 'idle' | 'scanning' | 'complete' | 'cancelled' | 'error' | 'permission';
  generation: number; total: number; processed: number; located: number; unreadable: number;
  fullAccess: boolean; locationAccess: boolean;
};
type NativeGallery = { status: (token: string) => string; page: (token: string, offset: number, limit: number, generation: number) => string; scan: (token: string) => void; cancel: (token: string) => void; disconnect: (token: string) => void; settings?: (token: string) => void };
declare global { interface Window { OneWorldDeviceGallery?: NativeGallery; oneWorldGallerySession?: string } }
const initial: GalleryStatus = { state: 'idle', generation: 0, total: 0, processed: 0, located: 0, unreadable: 0, fullAccess: false, locationAccess: false };
export function deviceImageUrl(id: string, detail = false) {
  return `/__device-gallery/${encodeURIComponent(id)}.jpg?session=${encodeURIComponent(window.oneWorldGallerySession || '')}${detail ? '&size=detail' : ''}`;
}
export function useDeviceGallery(enabled=true) {
  const [available, setAvailable] = useState(false), [status, setStatus] = useState(initial), [photos, setPhotos] = useState<Moment[]>([]);
  const [reading, setReading] = useState(false), version = useRef(0), loaded = useRef('');
  useEffect(() => {
    if(!enabled)return;
    let disposed = false, busy = false;
    const poll = async () => {
      const bridge = window.OneWorldDeviceGallery, token = window.oneWorldGallerySession;
      if (disposed || busy || !bridge || !token) return;
      setAvailable(true);
      let next: GalleryStatus;
      try { next = JSON.parse(bridge.status(token)); if (!next.state) return; } catch { return; }
      setStatus(old => JSON.stringify(old) === JSON.stringify(next) ? old : next);
      if (next.state === 'idle' || next.state === 'permission') { loaded.current = ''; setPhotos(old => old.length ? [] : old); return; }
      if (next.state === 'scanning') {
        // Permission changes can revoke old GPS or image access; don't keep stale pins on screen.
        if (loaded.current) { loaded.current = ''; setPhotos([]); }
        return;
      }
      const key = `${token}:${next.generation}:${next.locationAccess}:${next.fullAccess}`;
      if (loaded.current === key) return;
      busy = true; setReading(true); const request = ++version.current;
      try {
        const items: Moment[] = [];
        for (let offset = 0; offset < next.processed; offset += 250) {
          if (disposed || request !== version.current || window.oneWorldGallerySession !== token) return;
          const rows: { id: string; title: string; takenAt: number; lat: number | null; lng: number | null }[] = JSON.parse(bridge.page(token, offset, 250, next.generation));
          if (!rows.length) break;
          items.push(...rows.map(row => ({ id: `device-${row.id}`, deviceMediaId: row.id, title: row.title, photoUrl: deviceImageUrl(row.id), memo: '', category: '사진' as const, lat: row.lat, lng: row.lng, location: row.lat !== null && row.lng !== null ? '사진에 담긴 촬영 장소' : '', takenAt: row.takenAt > 0 ? new Date(row.takenAt).toISOString() : '', gps: row.lat !== null && row.lng !== null, local: true, author: '나의 갤러리' })));
          // Yield between metadata batches so touches and progress remain responsive.
          await new Promise(resolve => setTimeout(resolve, 0));
        }
        const final: GalleryStatus = JSON.parse(bridge.status(token));
        if (!disposed && request === version.current && final.state !== 'scanning' && final.generation === next.generation) { setPhotos(items); loaded.current = key; }
      } catch { if (!disposed&&request===version.current) setStatus(old=>({...old,state:'error'})); }
      finally { busy = false; if (!disposed) setReading(false); }
    };
    const ready = () => { version.current++; loaded.current = ''; setPhotos([]); void poll(); };
    window.addEventListener('oneworld-gallery-ready', ready); void poll();
    const timer = setInterval(() => { if (!document.hidden) void poll(); }, 1000);
    return () => { disposed = true; version.current++; clearInterval(timer); window.removeEventListener('oneworld-gallery-ready', ready); };
  }, [enabled]);
  const scan = useCallback(() => { version.current++; loaded.current = ''; setPhotos(old=>old.length?[]:old); window.OneWorldDeviceGallery?.scan(window.oneWorldGallerySession || ''); }, []);
  const cancel = useCallback(() => window.OneWorldDeviceGallery?.cancel(window.oneWorldGallerySession || ''), []);
  const disconnect = useCallback(() => { version.current++; loaded.current = ''; setPhotos([]); window.OneWorldDeviceGallery?.disconnect(window.oneWorldGallerySession || ''); }, []);
  const settings = useCallback(() => window.OneWorldDeviceGallery?.settings?.(window.oneWorldGallerySession || ''), []);
  return { available, status, photos, reading, scan, cancel, disconnect, settings };
}
