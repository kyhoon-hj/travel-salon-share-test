import { apiFetch } from '../utils/api';
import { useEffect, useRef, useState } from 'react';
import * as gl from 'maplibre-gl';
import { Plane, RefreshCw, X, Eye, ArrowDown, Undo2 } from 'lucide-react';
import type { Aircraft } from '../../server/aircraft';
import { motionTokens } from './motionTokens';

type ViewMode = 'cockpit' | 'above';
type SavedCamera = { center: [number, number]; zoom: number; bearing: number; pitch: number; padding: gl.PaddingOptions };
const duration = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : motionTokens.duration.slow;

export default function AircraftPanel({ map, onClose }: { map: gl.Map; onClose: () => void }) {
  const [radius, setRadius] = useState(100), [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('지도를 원하는 나라로 옮긴 뒤 조회해 주세요.');
  const [selected, setSelected] = useState<Aircraft | null>(null), [view, setView] = useState<ViewMode | null>(null);
  const [count, setCount] = useState(0), [at, setAt] = useState(0);
  const rows = useRef<Aircraft[]>([]), abort = useRef<AbortController | null>(null), saved = useRef<SavedCamera | null>(null);

  function leaveView(restore = true) {
    const camera = saved.current; saved.current = null; setView(null);
    if (restore && camera) map.easeTo({ ...camera, duration: duration() });
  }
  function choose(plane: Aircraft | null) { leaveView(); setSelected(plane); }

  useEffect(() => {
    const c = document.createElement('canvas'); c.width = 64; c.height = 64;
    const x = c.getContext('2d')!;
    x.beginPath(); x.moveTo(32,4); x.lineTo(38,25); x.lineTo(58,39); x.lineTo(58,44); x.lineTo(37,38); x.lineTo(36,51); x.lineTo(43,57); x.lineTo(43,61); x.lineTo(32,57); x.lineTo(21,61); x.lineTo(21,57); x.lineTo(28,51); x.lineTo(27,38); x.lineTo(6,44); x.lineTo(6,39); x.lineTo(26,25); x.closePath();
    x.lineJoin = 'round';
    x.strokeStyle = '#fffdf3'; x.lineWidth = 8; x.stroke();
    x.strokeStyle = '#243a56'; x.lineWidth = 4; x.stroke();
    x.fillStyle = '#ffce51'; x.fill();
    map.addImage('travel-airplane', x.getImageData(0,0,64,64), { pixelRatio: 2 });
    map.addSource('travel-aircraft', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    map.addLayer({ id: 'travel-aircraft-icons', type: 'symbol', source: 'travel-aircraft', layout: {
      'icon-image': 'travel-airplane', 'icon-size': 1.1, 'icon-rotate': ['get','heading'], 'icon-rotation-alignment': 'map', 'icon-allow-overlap': true,
      'text-field': ['get','callsign'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-offset': [0,2], 'text-optional': true,
    }, paint: { 'text-color': '#344566', 'text-halo-color': '#fffdf5', 'text-halo-width': 2 } });
    const click = (e: gl.MapMouseEvent) => {
      const hit = map.queryRenderedFeatures(e.point, { layers: ['travel-aircraft-icons'] })[0];
      if (hit) choose(rows.current.find(p => p.id === hit.properties.id) || null);
    };
    map.on('click', click);
    return () => {
      abort.current?.abort(); map.off('click', click);
      // Restore the previous map when this panel closes or another tab/timeline opens.
      if (saved.current && map.getCanvas().isConnected) { map.jumpTo(saved.current); saved.current = null; }
      if (map.getLayer('travel-aircraft-icons')) map.removeLayer('travel-aircraft-icons');
      if (map.getSource('travel-aircraft')) map.removeSource('travel-aircraft');
      if (map.hasImage('travel-airplane')) map.removeImage('travel-airplane');
    };
  }, [map]);

  async function load() {
    if (map.getZoom() < 4) { setMessage('나라나 도시가 보이도록 지도를 조금 확대해 주세요.'); return; }
    const center = saved.current?.center || map.getCenter().toArray();
    leaveView(); abort.current?.abort();
    const controller = new AbortController(); abort.current = controller;
    setBusy(true); setMessage('하늘의 여행자를 찾고 있어요…'); setSelected(null); setCount(0); setAt(0); rows.current = [];
    (map.getSource('travel-aircraft') as gl.GeoJSONSource).setData({ type: 'FeatureCollection', features: [] });
    try {
      const lng = ((center[0] + 540) % 360) - 180;
      const response = await apiFetch(`/api/v2/aircraft?lat=${center[1].toFixed(3)}&lng=${lng.toFixed(3)}&radius=${radius}`, { signal: controller.signal });
      const data = await response.json(); if (!response.ok) throw Error(data.error); if (controller.signal.aborted) return;
      rows.current = data.aircraft; setCount(data.aircraft.length); setAt(data.at);
      setMessage(data.aircraft.length ? `조회 지역의 항공기 ${data.aircraft.length}대` : '지금 이 지역에서 수신된 항공기가 없어요.');
      (map.getSource('travel-aircraft') as gl.GeoJSONSource).setData({ type: 'FeatureCollection', features: data.aircraft.map((p: Aircraft) => ({
        type: 'Feature', properties: { id: p.id, callsign: p.callsign, heading: p.heading }, geometry: { type: 'Point', coordinates: [p.lng,p.lat] },
      })) });
    } catch (e) { if (!controller.signal.aborted) setMessage(e instanceof Error ? e.message : '다시 조회해 주세요.'); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }

  function overview() {
    if (!rows.current.length) return; leaveView(false);
    const bounds = new gl.LngLatBounds(), anchor = rows.current[0].lng, height = map.getContainer().clientHeight;
    rows.current.forEach(p => bounds.extend([anchor + ((p.lng - anchor + 540) % 360) - 180, p.lat]));
    map.fitBounds(bounds, { padding: { top: Math.min(200,height*.3), bottom: Math.min(260,height*.35), left:45, right:45 }, maxZoom:10, pitch:0, bearing:0, duration:duration() });
  }

  function lookFromPlane(mode: ViewMode) {
    if (!selected) return;
    if (!saved.current) saved.current = { center: map.getCenter().toArray(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch(), padding: map.getPadding() };
    // A 3D map perspective of the last observation, never a simulated live video/flight.
    // A height floor keeps a low or missing barometric altitude above map terrain.
    const ground = map.queryTerrainElevation([selected.lng,selected.lat]) || 0;
    const altitude = Math.max(Number.isFinite(selected.altitude) ? selected.altitude! : 2000, ground + 500);
    const target = map.calculateCameraOptionsFromCameraLngLatAltRotation([selected.lng,selected.lat], altitude, selected.heading, mode === 'cockpit' ? 70 : 0);
    map.easeTo({ ...target, padding: { top:0, bottom:0, left:0, right:0 }, duration:duration() });
    setView(mode);
  }

  return <section className={`aircraft-panel${view ? ' is-viewing' : ''}`} aria-label="비행기 위치">
    <header><strong><Plane size={17}/>{view && selected ? `${selected.callsign} · ${view === 'cockpit' ? '조종석 시점' : '위에서 보기'}` : '하늘의 여행자'}</strong><button className="icon-button" aria-label="비행기 메뉴 닫기" onClick={onClose}><X size={17}/></button></header>
    {!view && <>
      <div><select aria-label="항공기 조회 반경" value={radius} onChange={e => setRadius(Number(e.target.value))}>{[50,100,200].map(n => <option key={n} value={n}>반경 {n}km</option>)}</select><button className="primary" disabled={busy} onClick={() => void load()}><RefreshCw size={14}/>{busy ? '조회 중…' : '이 지역 비행기 보기'}</button></div>
      <p role="status">{message}</p>
      {count > 0 && <><button className="text-button" onClick={overview}>비행기 위치 한눈에 보기</button><select className="aircraft-picker" aria-label="비행기 선택" value={selected?.id || ''} onChange={e => choose(rows.current.find(p => p.id === e.target.value) || null)}><option value="">비행기를 골라 시점 보기</option>{rows.current.map(p => <option key={p.id} value={p.id}>{p.callsign}{p.altitude !== null ? ` · 고도 ${p.altitude.toLocaleString()}m` : ''}</option>)}</select></>}
      {at > 0 && <small>{new Date(at).toLocaleTimeString('ko-KR')} 조회 · 1분 내 같은 지역은 저장된 결과</small>}
    </>}
    {selected && <div className="aircraft-detail">
      {!view && <b>{selected.callsign}</b>}
      <span>고도 {selected.altitude === null ? '정보 없음' : `${selected.altitude.toLocaleString()}m`} · 속도 {selected.speed === null ? '정보 없음' : `${selected.speed}km/h`}</span>
      <div className="aircraft-view-actions"><button aria-pressed={view === 'cockpit'} onClick={() => lookFromPlane('cockpit')}><Eye size={15}/>조종석 시점</button><button aria-pressed={view === 'above'} onClick={() => lookFromPlane('above')}><ArrowDown size={15}/>위에서 보기</button>{view && <button onClick={() => leaveView()}><Undo2 size={15}/>원래 지도</button>}</div>
      <small>{view ? '위치·진행 방향 기반 3D 지도 시점 · 화면을 움직여 둘러보세요.' : '지도 위 비행기를 눌러도 선택할 수 있어요.'}</small>
      <small>실제 기내 영상이 아니며, 조회한 위치 기준이에요. 수신 지연이 있어요.</small>
    </div>}
    {!selected && at > 0 && <small>수신 지연이 있는 조회 시점 정보예요.</small>}
    <a href="https://www.adsb.lol/docs/open-data/api/" target="_blank" rel="noreferrer">adsb.lol · ODbL 1.0{view&&at>0?` · ${new Date(at).toLocaleTimeString('ko-KR')} 조회`:''}</a>
  </section>;
}
