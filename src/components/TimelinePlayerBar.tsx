import { ChevronLeft, ChevronRight, Pause, Play, Route, X } from 'lucide-react';
import type { TravelPhoto } from '../types/world';
import { formatKoreanDate } from '../utils/exif';
import { calcTotalRouteKm } from '../utils/traveler';

interface TimelinePlayerBarProps {
  routePhotos: TravelPhoto[];
  routeScope: 'all' | 'mine';
  myPhotoCount: number;
  activeIndex: number | null;
  isPlaying: boolean;
  onChangeScope: (scope: 'all' | 'mine') => void;
  onSelectIndex: (index: number) => void;
  onTogglePlay: () => void;
  onClose: () => void;
}

export function TimelinePlayerBar({
  routePhotos,
  routeScope,
  myPhotoCount,
  activeIndex,
  isPlaying,
  onChangeScope,
  onSelectIndex,
  onTogglePlay,
  onClose,
}: TimelinePlayerBarProps) {
  const totalKm = calcTotalRouteKm(routePhotos);
  const currentIdx = activeIndex ?? 0;
  const activePhoto = routePhotos[currentIdx] || null;

  return (
    <div className="fixed bottom-20 left-1/2 -translate-x-1/2 z-20 w-[min(780px,94vw)] bg-[#0F1722]/96 border border-white/12 rounded-2xl shadow-2xl overflow-hidden">
      {/* Top control strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10">
        <div className="flex items-center gap-2.5">
          <Route className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-xs font-semibold text-white">사진 이동 타임라인</span>
          <span className="text-[11px] font-mono-tabular text-slate-400">
            {routePhotos.length}개 지점 · 총 {totalKm.toFixed(1)} km
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-white/5 p-0.5 rounded-lg text-[11px]">
            <button
              type="button"
              onClick={() => onChangeScope('all')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                routeScope === 'all' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              전체 여행
            </button>
            <button
              type="button"
              onClick={() => onChangeScope('mine')}
              className={`px-2.5 py-1 rounded-md font-medium transition-colors ${
                routeScope === 'mine' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              내 사진만 ({myPhotoCount})
            </button>
          </div>

          {routePhotos.length > 0 && (
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelectIndex(Math.max(0, currentIdx - 1))}
                disabled={currentIdx <= 0}
                aria-label="이전 위치"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-slate-200 disabled:opacity-35 transition-colors"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onTogglePlay}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  isPlaying
                    ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                    : 'bg-amber-400 text-slate-950 hover:bg-amber-300'
                }`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? '일시정지' : '경로 재생'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectIndex(Math.min(routePhotos.length - 1, currentIdx + 1))}
                disabled={currentIdx >= routePhotos.length - 1}
                aria-label="다음 위치"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/12 text-slate-200 disabled:opacity-35 transition-colors"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label="타임라인 닫기"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Horizontal chronological stop strip */}
      {routePhotos.length === 0 ? (
        <div className="px-4 py-4 text-xs text-slate-400 text-center">
          표시할 사진 기록이 없습니다. 상단 <strong className="text-amber-300">사진 · 공유마커</strong> 버튼으로 폰 사진을 올려보세요.
        </div>
      ) : (
        <div className="px-3 py-2.5 flex items-center gap-2.5 overflow-x-auto atlas-scroll">
          {routePhotos.map((photo, idx) => {
            const isCurrent = activeIndex === idx;
            return (
              <button
                key={photo.id}
                type="button"
                onClick={() => onSelectIndex(idx)}
                className={`group shrink-0 flex items-center gap-2.5 p-1.5 pr-3 rounded-xl border text-left transition-colors ${
                  isCurrent
                    ? 'bg-amber-400/18 border-amber-400/60'
                    : 'bg-[#0B1117]/80 border-white/10 hover:border-white/25'
                }`}
              >
                <div className="relative w-12 h-10 rounded-lg overflow-hidden bg-slate-900 shrink-0">
                  <img
                    src={photo.photoUrl}
                    alt={photo.title}
                    className="w-full h-full object-cover"
                  />
                  <span
                    className={`absolute top-0.5 left-0.5 px-1 text-[10px] font-mono-tabular font-bold rounded ${
                      isCurrent ? 'bg-amber-400 text-slate-950' : 'bg-black/75 text-white'
                    }`}
                  >
                    {idx + 1}
                  </span>
                </div>
                <div className="min-w-0 max-w-[140px]">
                  <div className="text-xs font-medium text-slate-100 truncate">{photo.title}</div>
                  <div className="text-[10px] font-mono-tabular text-slate-400 truncate mt-0.5">
                    {formatKoreanDate(photo.takenAt || photo.createdAt).split(' ').slice(0, 3).join(' ')}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {activePhoto && activeIndex !== null && (
        <div className="px-4 py-1.5 bg-[#0B1117]/80 border-t border-white/8 flex items-center justify-between text-[11px] text-slate-300">
          <span className="truncate">
            #{activeIndex + 1} · {activePhoto.regionName} · {activePhoto.title}
          </span>
          <span className="font-mono-tabular text-amber-300 shrink-0 ml-2">
            {formatKoreanDate(activePhoto.takenAt || activePhoto.createdAt)}
          </span>
        </div>
      )}
    </div>
  );
}
