import { apiFetch } from '../utils/api';
import { useEffect, useRef, useState } from 'react';
import type Hls from 'hls.js';
import { Maximize2, Minimize2, Minus, Plus, RotateCcw, Play, Pause } from 'lucide-react';

export default function CctvPlayer({ cameraId }: { cameraId: string }) {
  const video = useRef<HTMLVideoElement>(null);
  const [frame, setFrame] = useState('');
  const [provider, setProvider] = useState('');
  const viewport = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [view, setView] = useState({ zoom: 1, x: 0, y: 0 });
  const transform = useRef(view), pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ distance: number; zoom: number } | null>(null);
  function changeView(zoom: number, x = transform.current.x, y = transform.current.y) {
    const z = Math.min(5, Math.max(1, zoom)), box = viewport.current;
    const maxX = (box?.clientWidth || 0) * (z - 1) / 2, maxY = (box?.clientHeight || 0) * (z - 1) / 2;
    const next = { zoom: z, x: Math.max(-maxX, Math.min(maxX, x)), y: Math.max(-maxY, Math.min(maxY, y)) };
    transform.current = next;setView(next);
  }
  useEffect(() => {
    const back = (e: Event) => { if (expanded) { e.preventDefault();setExpanded(false); } };
    window.addEventListener('oneworld-video-back', back);
    return () => window.removeEventListener('oneworld-video-back', back);
  }, [expanded]);
  useEffect(() => { changeView(1, 0, 0);pointers.current.clear();pinch.current = null; }, [cameraId, expanded]);
  const [attempt, setAttempt] = useState(0), [state, setState] = useState<'loading' | 'playing' | 'paused' | 'error'>('loading');
  const [message, setMessage] = useState('CCTV를 연결하고 있어요…');
  useEffect(() => {
    const element = video.current;if (!element) return;
    const controller = new AbortController();let destroyed = false, hls: Hls | undefined, wasPlaying = false, imageTimer: ReturnType<typeof setInterval> | undefined;
    setFrame('');setProvider('');
    setState('loading');setMessage('CCTV를 연결하고 있어요…');
    const fail = (text: string) => { if (destroyed) return;setState('error');setMessage(text);hls?.destroy();hls = undefined;element.pause();element.removeAttribute('src');element.load(); };
    const play = () => { if (!destroyed) element.play().catch(() => { if (!destroyed) { setState('paused');setMessage('재생 버튼을 눌러 주세요.'); } }); };
    const started = () => { setState('playing');setMessage('영상 재생 중'); };
    const paused = () => { setState(old => old === 'error' || old === 'loading' ? old : 'paused'); };
    const mediaError = () => { if (element.error) fail('이 기기에서 영상을 재생하지 못했어요. 다시 연결해 주세요.'); };
    element.addEventListener('playing', started);element.addEventListener('pause', paused);element.addEventListener('error', mediaError);
    const visible = () => {
      if (document.hidden) { wasPlaying = !element.paused;hls?.stopLoad();element.pause(); }
      else if (wasPlaying) { hls?.startLoad(-1);play(); }
    };
    document.addEventListener('visibilitychange', visible);
    (async () => {
      try {
        const response = await apiFetch(`/api/v2/cameras/${encodeURIComponent(cameraId)}/playback`, { signal: controller.signal });
        const source = await response.json();if (!response.ok) throw Error(source.message || source.error || '영상을 연결하지 못했어요.');
        if (destroyed) return;
        setProvider(source.source || '');
        const url=typeof source.url==='string'?new URL(source.url):null;
        if (!url || url.protocol!=='https:' || url.username || url.password)throw Error('영상 연결 주소를 확인하지 못했어요.');
        if (source.kind === 'image') {
          setFrame(url.href);setMessage('제공처 사진을 가져오고 있어요…');
          imageTimer = setInterval(() => {
            if (!document.hidden) {
              const updated=new URL(url);
              updated.searchParams.set('t',String(Math.floor(Date.now()/600000)));
              setFrame(updated.href);
            }
          }, 600000);
        } else {
          const { default: HlsPlayer } = await import('hls.js');if (destroyed) return;
          if (!HlsPlayer.isSupported()) {
            if (element.canPlayType('application/vnd.apple.mpegurl')) { element.src=url.href;play();return; }
            throw Error('이 브라우저는 CCTV 영상 형식을 지원하지 않아요.');
          }
          hls = new HlsPlayer({ enableWorker: true, maxBufferLength: 12, maxMaxBufferLength: 20, backBufferLength: 0, maxBufferSize: 12 * 1024 * 1024, capLevelToPlayerSize: true });
          hls.on(HlsPlayer.Events.MANIFEST_PARSED, play);
          hls.on(HlsPlayer.Events.ERROR, (_event, data) => { if (data.fatal) fail('영상 연결이 끊겼어요. 다시 연결해 주세요.'); });
          hls.loadSource(url.href);hls.attachMedia(element);
        }
      } catch (error) { if (!controller.signal.aborted) fail(error instanceof Error ? error.message : '영상을 연결하지 못했어요.'); }
    })();
    return () => {
      destroyed = true;controller.abort();clearInterval(imageTimer);document.removeEventListener('visibilitychange', visible);
      element.removeEventListener('playing', started);element.removeEventListener('pause', paused);element.removeEventListener('error', mediaError);
      hls?.destroy();element.pause();element.removeAttribute('src');element.load();
    };
  }, [cameraId, attempt]);
  return <div className={`cctv-player ${expanded ? 'cctv-expanded' : ''}`} data-playback-state={state}>
    {expanded && <header className="expanded-video-header"><strong>CCTV 크게 보기</strong><button className="secondary" onClick={() => setExpanded(false)}><Minimize2 size={17}/>작게 보기</button></header>}
    <div ref={viewport} className={`cctv-viewport ${view.zoom > 1 ? 'zoomed' : ''}`} aria-label="CCTV 확대 및 이동 화면"
      onPointerDown={e => { if (!video.current?.videoWidth && !frame) return;e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });if (pointers.current.size === 2) { const [a,b] = [...pointers.current.values()];pinch.current = { distance: Math.hypot(a.x-b.x,a.y-b.y), zoom: transform.current.zoom }; } }}
      onPointerMove={e => { const previous = pointers.current.get(e.pointerId);if (!previous) return;pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });if (pointers.current.size === 2 && pinch.current) { const [a,b] = [...pointers.current.values()];changeView(pinch.current.zoom * Math.hypot(a.x-b.x,a.y-b.y) / Math.max(1,pinch.current.distance)); } else if (transform.current.zoom > 1) changeView(transform.current.zoom,transform.current.x+e.clientX-previous.x,transform.current.y+e.clientY-previous.y); }}
      onPointerUp={e => { pointers.current.delete(e.pointerId);pinch.current = null; }} onPointerCancel={e => { pointers.current.delete(e.pointerId);pinch.current = null; }}
      onDoubleClick={() => changeView(transform.current.zoom > 1 ? 1 : 2,0,0)}>
      <video crossOrigin="anonymous" ref={video} hidden={!!frame} autoPlay muted playsInline preload="none" aria-label="선택한 CCTV 영상" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}/>
      {frame && <img crossOrigin="anonymous" className="cctv-frame" src={frame} alt="선택한 CCTV의 제공처 사진" onLoad={() => { setState('playing');setMessage('사진형 CCTV · 약 10분마다 갱신'); }} onError={() => { setState('error');setMessage('사진을 연결하지 못했어요. 다시 시도해 주세요.'); }} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom})` }}/>}
      {view.zoom > 1 && <span className="video-pan-hint">끌어서 화면 이동</span>}
    </div>
    <div className="video-controls" aria-label="영상 보기 조절">
      {!frame && <button disabled={state === 'loading' || state === 'error'} aria-label={state === 'playing' ? '영상 일시정지' : '영상 재생'} onClick={() => { const el = video.current;if (!el) return;if (el.paused) void el.play().catch(() => {});else el.pause(); }}>{state === 'playing' ? <Pause size={19}/> : <Play size={19}/>}</button>}
      <button aria-label="영상 축소" disabled={view.zoom <= 1} onClick={() => changeView(transform.current.zoom - .5)}><Minus size={19}/></button><span>{view.zoom.toFixed(1)}배</span><button aria-label="영상 확대" disabled={view.zoom >= 5} onClick={() => changeView(transform.current.zoom + .5)}><Plus size={19}/></button>
      <button aria-label="영상 원래 크기" onClick={() => changeView(1,0,0)}><RotateCcw size={18}/></button>
      <button className="video-expand-button" onClick={() => setExpanded(v => !v)}>{expanded ? <Minimize2 size={18}/> : <Maximize2 size={18}/>}{expanded ? '작게 보기' : '크게 보기'}</button>
    </div>
    <div className={`cctv-playback-status ${state}`} role="status"><span>{state === 'paused' ? '일시정지 · 재생 버튼을 눌러 주세요' : message}</span>{state === 'error' && <button className="secondary" onClick={() => setAttempt(n => n + 1)}>다시 연결</button>}</div>
    <small>{provider || '제공처의 공개 영상'} · {frame ? '사진 촬영 시점은 제공처마다 달라요' : '영상에 지연이 있을 수 있어요'}</small>
  </div>;
}
