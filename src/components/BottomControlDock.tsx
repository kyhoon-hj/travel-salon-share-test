import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Compass, Eye, Layers, Sun } from 'lucide-react';
import type { ClimateStatus, ClimateTimeMode, MapLayerStyle } from '../types/world';

interface BottomControlDockProps {
  layerStyle: MapLayerStyle;
  climateMode: ClimateTimeMode;
  climateStatus: ClimateStatus;
  showMyPhotos: boolean;
  showSharedPhotos: boolean;
  showPlaceMarkers: boolean;
  show3DBuildings: boolean;
  showTravelRoute: boolean;
  showTimelineBar: boolean;
  onChangeLayerStyle: (style: MapLayerStyle) => void;
  onChangeClimateMode: (mode: ClimateTimeMode) => void;
  onToggleMyPhotos: () => void;
  onToggleSharedPhotos: () => void;
  onTogglePlaceMarkers: () => void;
  onToggle3DBuildings: () => void;
  onToggleTravelRoute: () => void;
  onToggleTimelineBar: () => void;
  onSelectCameraPreset: (
    preset: 'world' | 'korea' | 'capital' | 'seoul' | 'busan' | 'jeju' | 'tokyo' | 'paris' | 'newyork',
  ) => void;
}

export function BottomControlDock({
  layerStyle,
  climateMode,
  climateStatus,
  showMyPhotos,
  showSharedPhotos,
  showPlaceMarkers,
  show3DBuildings,
  showTravelRoute,
  showTimelineBar,
  onChangeLayerStyle,
  onChangeClimateMode,
  onToggleMyPhotos,
  onToggleSharedPhotos,
  onTogglePlaceMarkers,
  onToggle3DBuildings,
  onToggleTravelRoute,
  onToggleTimelineBar,
  onSelectCameraPreset,
}: BottomControlDockProps) {
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key.toLowerCase() === 'h' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement)
      ) {
        setCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[95vw]">
      <button
        type="button"
        onClick={() => setCollapsed((v) => !v)}
        className="mb-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-t-lg bg-[#0F1722]/92 border border-white/12 border-b-0 text-[11px] font-medium text-slate-300 hover:text-white transition-colors whitespace-nowrap shrink-0"
      >
        {collapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        <span>{collapsed ? '컨트롤 열기 (H)' : '화면 넓게 보기 (H)'}</span>
      </button>

      {!collapsed && (
        <div className="w-full overflow-x-auto no-scrollbar bg-[#0F1722]/94 border border-white/12 rounded-xl px-4 py-2.5 shadow-2xl flex items-center gap-4">
          {/* Camera presets */}
          <div className="flex items-center gap-1 shrink-0">
            <Compass className="w-3.5 h-3.5 text-slate-400 mr-1" />
            {(
              [
                ['world', '전세계'],
                ['korea', '대한민국'],
                ['capital', '수도권'],
                ['seoul', '서울 3D'],
                ['busan', '부산'],
                ['jeju', '제주'],
                ['tokyo', '도쿄'],
                ['paris', '파리'],
                ['newyork', '뉴욕'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => onSelectCameraPreset(key)}
                className="px-2.5 py-1.5 text-xs font-medium rounded-md text-slate-300 hover:text-white hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                {label}
              </button>
            ))}
          </div>

          <div className="w-px h-5 bg-white/10 shrink-0" />

          {/* Basemap style */}
          <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg shrink-0">
            <Layers className="w-3.5 h-3.5 text-slate-400 mx-1.5" />
            {(
              [
                ['satellite-labels', '실사+지명'],
                ['satellite', '순수 위성'],
                ['terrain-relief', '고도 지형'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeLayerStyle(id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  layerStyle === id ? 'bg-slate-100 text-slate-900' : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="w-px h-5 bg-white/10 shrink-0" />

          {/* Lighting / Climate time */}
          <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg shrink-0">
            <Sun className="w-3.5 h-3.5 text-slate-400 mx-1.5" />
            {(
              [
                ['auto', `시계 (${climateStatus.label})`],
                ['day', '낮'],
                ['sunset', '노을'],
                ['night', '밤'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => onChangeClimateMode(id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  climateMode === id ? 'bg-sky-400/25 text-sky-200 border border-sky-400/40' : 'text-slate-300 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="w-px h-5 bg-white/10 shrink-0" />

          {/* Travel layer toggles */}
          <div className="flex items-center gap-1.5 shrink-0">
            <Eye className="w-3.5 h-3.5 text-slate-400 mr-0.5" />
            <button
              type="button"
              onClick={onToggleMyPhotos}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                showMyPhotos
                  ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              내 사진
            </button>
            <button
              type="button"
              onClick={onToggleSharedPhotos}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                showSharedPhotos
                  ? 'bg-sky-400/15 border-sky-400/40 text-sky-200'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              공유 사진
            </button>
            <button
              type="button"
              onClick={onTogglePlaceMarkers}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                showPlaceMarkers
                  ? 'bg-emerald-400/15 border-emerald-400/40 text-emerald-200'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              공유 스팟
            </button>
            <button
              type="button"
              onClick={onToggleTravelRoute}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                showTravelRoute
                  ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              이동 라인
            </button>
            <button
              type="button"
              onClick={onToggleTimelineBar}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                showTimelineBar
                  ? 'bg-amber-400/20 border-amber-400/50 text-amber-100'
                  : 'border-white/10 text-slate-400 hover:text-slate-200'
              }`}
            >
              타임라인
            </button>
            <button
              type="button"
              onClick={onToggle3DBuildings}
              className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 ${
                show3DBuildings
                  ? 'bg-slate-100/15 border-slate-300/40 text-slate-100'
                  : 'border-white/10 text-slate-500 hover:text-slate-300'
              }`}
            >
              3D 건물
            </button>
          </div>

        </div>
      )}
    </div>
  );
}
