import { useMemo, useState } from 'react';
import { Award, Camera, Globe, Lock, MapPin, Route, Search, Star, Trophy, User } from 'lucide-react';
import type { TravelFeedItem, TravelPhoto } from '../types/world';
import { formatCoordinates, formatKoreanDate } from '../utils/exif';
import { calcDistanceKm, calcTotalRouteKm } from '../utils/traveler';

interface JournalArchiveViewProps {
  photos: TravelPhoto[];
  feed: TravelFeedItem[];
  viewerKey: string;
  onFlyToPhoto: (photo: TravelPhoto) => void;
  onRatePhoto: (photoId: string, stars: number) => Promise<void>;
  onOpenComposer: () => void;
}

type ViewMode = 'ranking' | 'timeline';
type JournalFilter = 'all' | 'mine' | 'public' | 'exif';

function describeFeedItem(item: TravelFeedItem): { label: string; detail: string; accent: string } {
  if (item.eventType === 'SPOT_REGISTERED') {
    return {
      label: '커뮤니티 장소 홍보 · 등록',
      detail: `${item.actorName}님이 ${item.regionName}에 '${item.targetTitle}' 스팟을 등록했습니다.`,
      accent: 'text-emerald-300',
    };
  }
  if (item.eventType === 'PHOTO_SHARED') {
    return {
      label: '명소 사진 공유',
      detail: `${item.actorName}님이 '${item.targetTitle}' 사진을 모두와 공유했습니다.`,
      accent: 'text-sky-300',
    };
  }
  if (item.eventType === 'PHOTO_DELETED') {
    return {
      label: '사진 기록 삭제',
      detail: `'${item.targetTitle}' 기록이 정리되었습니다.`,
      accent: 'text-slate-400',
    };
  }
  return {
    label: '여행 사진 기록',
    detail: `${item.actorName}님이 ${item.regionName}에 '${item.targetTitle}' 사진을 남겼습니다.`,
    accent: 'text-amber-300',
  };
}

export function JournalArchiveView({
  photos,
  feed,
  viewerKey,
  onFlyToPhoto,
  onRatePhoto,
  onOpenComposer,
}: JournalArchiveViewProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('ranking');
  const [filter, setFilter] = useState<JournalFilter>('all');
  const [query, setQuery] = useState('');
  const [ratingBusyId, setRatingBusyId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = photos.filter((ev) => {
      const isMine = ev.ownerKey === viewerKey;
      if (filter === 'mine' && !isMine) return false;
      if (filter === 'public' && ev.visibility !== 'PUBLIC') return false;
      if (filter === 'exif' && !ev.hasExifGps) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.memo.toLowerCase().includes(q) ||
        ev.regionName.toLowerCase().includes(q) ||
        ev.authorName.toLowerCase().includes(q)
      );
    });

    if (viewMode === 'ranking') {
      return [...list].sort(
        (a, b) =>
          (b.ratingSum ?? 0) - (a.ratingSum ?? 0) ||
          (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0) ||
          (b.takenAt || b.createdAt).localeCompare(a.takenAt || a.createdAt),
      );
    }

    return [...list].sort((a, b) =>
      (a.takenAt || a.createdAt).localeCompare(b.takenAt || b.createdAt),
    );
  }, [photos, filter, query, viewerKey, viewMode]);

  const photographerLeaderboard = useMemo(() => {
    const map = new Map<
      string,
      { authorName: string; ownerKey: string; totalStars: number; photoCount: number }
    >();
    for (const p of photos) {
      if (p.visibility !== 'PUBLIC') continue;
      const existing = map.get(p.ownerKey);
      const stars = p.ratingSum ?? 0;
      if (existing) {
        existing.totalStars += stars;
        existing.photoCount += 1;
      } else {
        map.set(p.ownerKey, {
          authorName: p.authorName,
          ownerKey: p.ownerKey,
          totalStars: stars,
          photoCount: 1,
        });
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.totalStars - a.totalStars || b.photoCount - a.photoCount)
      .slice(0, 5);
  }, [photos]);

  const totalKm = useMemo(() => calcTotalRouteKm(filtered), [filtered]);

  return (
    <div className="fixed inset-x-0 top-[var(--app-header-height)] bottom-0 z-20 bg-[#0B1117]/95 overflow-y-auto atlas-scroll">
      <div className="max-w-5xl mx-auto px-6 py-8 space-y-7">
        {/* Header & Mode Switch */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-semibold text-white">
              여행 사진 별점 랭킹 · 이동 타임라인
            </h1>
            <p className="text-sm text-slate-400 mt-1.5">
              {viewMode === 'ranking'
                ? '여행자들이 직접 찍어 올린 사진 중 누적 별점이 높은 명작이 최상단에 오릅니다. 별점을 남겨 경쟁에 참여하세요.'
                : `촬영 시간순으로 연결된 이동 경로(${filtered.length}개 지점 · 총 ${totalKm.toFixed(1)} km)입니다.`}
            </p>
          </div>
          <div className="flex items-center gap-2 bg-[#141C24] border border-white/10 p-1 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setViewMode('ranking')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'ranking'
                  ? 'bg-amber-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>별점순 랭킹</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('timeline')}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'timeline'
                  ? 'bg-sky-400 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Route className="w-3.5 h-3.5" />
              <span>이동 타임라인</span>
            </button>
          </div>
        </div>

        {/* Photographer Competition Leaderboard Strip */}
        {viewMode === 'ranking' && photographerLeaderboard.length > 0 && (
          <div className="bg-[#141C24] border border-amber-400/25 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                <span>포토그래퍼 누적 별점 순위</span>
              </div>
              <button
                type="button"
                onClick={onOpenComposer}
                className="text-xs font-semibold text-emerald-300 hover:text-emerald-200"
              >
                + 내 사진 올려 순위 도전
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {photographerLeaderboard.map((entry, idx) => {
                const isMe = entry.ownerKey === viewerKey;
                return (
                  <div
                    key={entry.ownerKey}
                    className={`rounded-xl px-3 py-2.5 border ${
                      idx === 0
                        ? 'bg-amber-400/10 border-amber-400/40'
                        : 'bg-[#0B1117] border-white/8'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular">
                      <span className={idx === 0 ? 'text-amber-300 font-bold' : 'text-slate-400'}>
                        {idx + 1}위
                      </span>
                      <span className="text-amber-300 font-semibold">{entry.totalStars}★</span>
                    </div>
                    <div className="text-xs font-semibold text-white truncate mt-1">
                      {entry.authorName}
                      {isMe ? ' (나)' : ''}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular">
                      사진 {entry.photoCount}장
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Filter Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="지역, 제목, 작성자 검색..."
              className="pl-9 pr-3 py-1.5 text-sm bg-[#141C24] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </div>
          <div className="flex items-center gap-1 p-1 bg-[#141C24] border border-white/10 rounded-lg">
            {(
              [
                ['all', `전체 (${photos.length})`],
                ['mine', '내 사진'],
                ['public', '모두 공유'],
                ['exif', 'EXIF GPS'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  filter === id ? 'bg-slate-100 text-slate-950' : 'text-slate-400 hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Content List */}
        {filtered.length === 0 ? (
          <div className="border border-white/10 bg-[#141C24] rounded-2xl p-12 text-center space-y-3">
            <p className="text-slate-300 text-sm">조건에 맞는 여행 사진 기록이 없습니다.</p>
            <button
              type="button"
              onClick={onOpenComposer}
              className="px-4 py-2 text-xs font-semibold bg-amber-400 text-slate-950 rounded-lg hover:bg-amber-300"
            >
              내 폰 사진 · 장소 홍보 등록하기
            </button>
          </div>
        ) : viewMode === 'ranking' ? (
          <div className="space-y-4">
            {filtered.map((ev, index) => {
              const isMine = ev.ownerKey === viewerKey;
              const isTopThree = index < 3;
              return (
                <div
                  key={ev.id}
                  className={`bg-[#141C24] rounded-2xl overflow-hidden border transition-colors grid grid-cols-1 md:grid-cols-[260px_1fr] ${
                    index === 0 ? 'border-amber-400/50' : 'border-white/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onFlyToPhoto(ev)}
                    className="relative aspect-[4/3] md:aspect-auto md:h-full bg-[#0B1117] overflow-hidden group text-left"
                  >
                    <img
                      src={ev.photoUrl}
                      alt={ev.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                    />
                    <div className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-md bg-black/75 text-xs font-mono-tabular font-bold text-amber-300">
                      #{index + 1}
                    </div>
                    <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] text-white font-mono-tabular bg-black/60 px-2 py-1 rounded">
                      <span className="truncate">{ev.regionName}</span>
                      <span className="flex items-center gap-1 shrink-0 ml-2 text-amber-300">
                        <MapPin className="w-3 h-3" />
                        3D 보기
                      </span>
                    </div>
                  </button>

                  <div className="p-4 md:p-5 flex flex-col justify-between space-y-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className={isTopThree ? 'text-amber-300 font-semibold font-mono-tabular' : 'text-slate-300 font-mono-tabular'}>
                            {index + 1}위
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <User className="w-3 h-3" />
                            {isMine ? `${ev.authorName} (내 사진)` : ev.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-tabular text-slate-300">
                            {formatKoreanDate(ev.takenAt || ev.createdAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 text-xs font-mono-tabular font-semibold text-amber-300">
                          <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                          <span>{(ev.ratingAvg ?? 0).toFixed(1)}</span>
                          <span className="text-slate-400 font-normal">
                            ({ev.ratingCount ?? 0}명 · 누적 {ev.ratingSum ?? 0}★)
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onFlyToPhoto(ev)}
                        className="text-left block"
                      >
                        <h2 className="font-display text-lg font-semibold text-white hover:text-amber-200 transition-colors">
                          {ev.title}
                        </h2>
                      </button>
                      <p className="text-xs md:text-sm text-slate-400 line-clamp-2 leading-relaxed">
                        {ev.memo || '작성된 여행 메모 없음'}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-white/8 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-1.5 text-xs">
                        <span className="text-slate-400">별점 투표:</span>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            disabled={ratingBusyId === ev.id}
                            onClick={async () => {
                              setRatingBusyId(ev.id);
                              try {
                                await onRatePhoto(ev.id, star);
                              } finally {
                                setRatingBusyId(null);
                              }
                            }}
                            aria-label={`${ev.title}에 ${star}점 주기`}
                            className="p-1 rounded hover:bg-white/10 transition-colors"
                          >
                            <Star
                              className={`w-4 h-4 ${
                                (ev.myRating ?? 0) >= star
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-600 hover:text-amber-300'
                              }`}
                            />
                          </button>
                        ))}
                        {ev.myRating && (
                          <span className="text-[11px] font-mono-tabular text-emerald-300 ml-1">
                            내 평가 {ev.myRating}★
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono-tabular">
                        <span>{formatCoordinates(ev.lat, ev.lng)}</span>
                        {ev.cameraModel && (
                          <span className="flex items-center gap-1">
                            <Camera className="w-3 h-3" />
                            {ev.cameraModel.split('·')[0].trim()}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="relative pl-6 md:pl-8 space-y-5 before:absolute before:left-2.5 md:before:left-3.5 before:top-3 before:bottom-3 before:w-[2px] before:bg-amber-400/25">
            {filtered.map((ev, index) => {
              const prev = index > 0 ? filtered[index - 1] : null;
              const legKm = prev ? calcDistanceKm(prev.lat, prev.lng, ev.lat, ev.lng) : 0;
              const isMine = ev.ownerKey === viewerKey;

              return (
                <div key={ev.id} className="relative">
                  <span
                    className={`absolute -left-6 md:-left-8 top-6 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-mono-tabular font-bold border-2 border-[#0B1117] ${
                      isMine ? 'bg-amber-400 text-slate-950' : 'bg-sky-400 text-slate-950'
                    }`}
                  >
                    {index + 1}
                  </span>

                  {prev && (
                    <div className="text-[11px] font-mono-tabular text-amber-300/80 mb-1.5 flex items-center gap-1.5">
                      <Route className="w-3.5 h-3.5" />
                      <span>이전 지점에서 {legKm.toFixed(1)} km 이동</span>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => onFlyToPhoto(ev)}
                    className="w-full group text-left bg-[#141C24] border border-white/10 hover:border-amber-400/50 rounded-2xl overflow-hidden transition-colors grid grid-cols-1 md:grid-cols-[240px_1fr]"
                  >
                    <div className="relative aspect-[4/3] md:aspect-auto md:h-full bg-[#0B1117] overflow-hidden">
                      <img
                        src={ev.photoUrl}
                        alt={ev.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                      />
                      <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[11px] text-white font-mono-tabular bg-black/55 px-2 py-1 rounded">
                        <span className="truncate">{ev.regionName}</span>
                        <span className="flex items-center gap-1 shrink-0 ml-2 text-amber-300">
                          <MapPin className="w-3 h-3" />
                          3D 보기
                        </span>
                      </div>
                    </div>

                    <div className="p-4 md:p-5 flex flex-col justify-between space-y-3">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                          <span className="font-mono-tabular text-slate-300">
                            {formatKoreanDate(ev.takenAt || ev.createdAt)}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            <User className="w-3 h-3" />
                            {isMine ? `${ev.authorName} (내 사진)` : ev.authorName}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            {ev.visibility === 'PUBLIC' ? (
                              <>
                                <Globe className="w-3 h-3 text-sky-400" />
                                <span className="text-sky-300">공유됨</span>
                              </>
                            ) : (
                              <>
                                <Lock className="w-3 h-3 text-amber-400" />
                                <span className="text-amber-300">비공개</span>
                              </>
                            )}
                          </span>
                        </div>

                        <h2 className="font-display text-lg font-semibold text-white">{ev.title}</h2>
                        <p className="text-xs md:text-sm text-slate-400 line-clamp-2 leading-relaxed">
                          {ev.memo || '작성된 여행 메모 없음'}
                        </p>
                      </div>

                      <div className="pt-2.5 border-t border-white/8 flex items-center justify-between text-[11px] text-slate-400 font-mono-tabular">
                        <span>{formatCoordinates(ev.lat, ev.lng)}</span>
                        <span className="text-amber-300">
                          ★ {(ev.ratingAvg ?? 0).toFixed(1)} ({ev.ratingSum ?? 0}★)
                        </span>
                      </div>
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {/* Recent Shared Activity Feed */}
        <div className="pt-6 border-t border-white/10 space-y-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">
              최근 공유 소식 ({feed.length})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              전세계 여행자들이 새로 등록한 커뮤니티 홍보 스팟과 현장 공유 사진 내역입니다.
            </p>
          </div>
          {feed.length === 0 ? (
            <p className="text-xs text-slate-500">아직 등록된 공유 소식이 없습니다.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {feed.slice(0, 10).map((item) => {
                const info = describeFeedItem(item);
                return (
                  <div
                    key={item.eventId}
                    className="bg-[#141C24] border border-white/8 rounded-xl px-4 py-3 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className={`text-[11px] font-mono-tabular ${info.accent}`}>{info.label}</div>
                      <p className="text-xs text-slate-200 leading-relaxed">{info.detail}</p>
                    </div>
                    <span className="text-[11px] font-mono-tabular text-slate-500 shrink-0">
                      {formatKoreanDate(item.occurredAt)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
