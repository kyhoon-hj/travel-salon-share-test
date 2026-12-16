import { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Camera,
  Check,
  Compass,
  Globe,
  Lock,
  MapPin,
  Maximize2,
  Pencil,
  Star,
  Trash2,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type { Place, TravelPhoto } from '../types/world';
import type { SelectedEntity } from './Korea3DMap';
import { formatCoordinates, formatKoreanDate } from '../utils/exif';
import { getSpotTypeMeta, getThemeMeta, inferSpotTheme, inferSpotType } from '../utils/themes';

interface DetailDrawerProps {
  selected: SelectedEntity;
  places: Place[];
  photos: TravelPhoto[];
  viewerKey: string;
  onClose: () => void;
  onUpdatePhoto: (
    id: string,
    patch: { title?: string; memo?: string; visibility?: 'PUBLIC' | 'PRIVATE' },
  ) => Promise<void>;
  onDeletePhoto: (id: string) => Promise<void>;
  onRatePhoto: (photoId: string, stars: number) => Promise<void>;
  onFlyAerialView: (place: Place) => void;
  onFlyTopView: (place: Place) => void;
  onAddPhotoAtPlace: (placeId: string) => void;
  onSelectPhoto: (photo: TravelPhoto) => void;
}

function StarRatingBar({
  ratingAvg = 0,
  ratingCount = 0,
  ratingSum = 0,
  myRating,
  disabled,
  onRate,
}: {
  ratingAvg?: number;
  ratingCount?: number;
  ratingSum?: number;
  myRating?: number | null;
  disabled?: boolean;
  onRate: (stars: number) => void;
}) {
  const [hoverStar, setHoverStar] = useState<number | null>(null);
  const activeDisplay = hoverStar ?? myRating ?? 0;

  return (
    <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3.5 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <div className="flex items-center gap-1.5 text-amber-300 font-semibold font-mono-tabular">
          <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
          <span>{ratingCount > 0 ? ratingAvg.toFixed(1) : '0.0'}</span>
          <span className="text-slate-400 font-normal">
            ({ratingCount}명 평가 · 누적 {ratingSum}★)
          </span>
        </div>
        {myRating ? (
          <span className="text-[11px] text-emerald-300 font-mono-tabular">내 별점 {myRating}★</span>
        ) : (
          <span className="text-[11px] text-slate-400">별점을 눌러 평가</span>
        )}
      </div>
      <div className="flex items-center gap-1.5" onMouseLeave={() => setHoverStar(null)}>
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeDisplay;
          return (
            <button
              key={star}
              type="button"
              disabled={disabled}
              onMouseEnter={() => setHoverStar(star)}
              onClick={() => onRate(star)}
              aria-label={`${star}점 별점 주기`}
              className="p-1.5 rounded-lg bg-white/5 hover:bg-amber-400/15 transition-colors disabled:opacity-50"
            >
              <Star
                className={`w-4 h-4 transition-colors ${
                  filled ? 'fill-amber-400 text-amber-400' : 'text-slate-600'
                }`}
              />
            </button>
          );
        })}
        <span className="ml-auto text-[11px] text-slate-400">첫 평가 +5P</span>
      </div>
    </div>
  );
}

export function DetailDrawer({
  selected,
  places,
  photos,
  viewerKey,
  onClose,
  onUpdatePhoto,
  onDeletePhoto,
  onRatePhoto,
  onFlyAerialView,
  onFlyTopView,
  onAddPhotoAtPlace,
  onSelectPhoto,
}: DetailDrawerProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editMemo, setEditMemo] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  const sortedPlacePhotos = useMemo(() => {
    if (!selected || selected.type !== 'place') return [];
    const list = photos.filter((h) => h.placeId === selected.data.id);
    return [...list].sort(
      (a, b) =>
        (b.ratingSum ?? 0) - (a.ratingSum ?? 0) ||
        (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0) ||
        (b.takenAt || b.createdAt).localeCompare(a.takenAt || a.createdAt),
    );
  }, [selected, photos]);

  if (!selected) return null;

  if (selected.type === 'photo') {
    const photo = selected.data;
    const isMine = photo.ownerKey === viewerKey;
    const linkedPlace = photo.placeId ? places.find((p) => p.id === photo.placeId) : null;

    const startEdit = () => {
      setEditTitle(photo.title);
      setEditMemo(photo.memo);
      setEditing(true);
    };

    const saveEdit = async () => {
      setBusy(true);
      try {
        await onUpdatePhoto(photo.id, { title: editTitle, memo: editMemo });
        setEditing(false);
      } finally {
        setBusy(false);
      }
    };

    const toggleVisibility = async () => {
      setBusy(true);
      try {
        await onUpdatePhoto(photo.id, {
          visibility: photo.visibility === 'PUBLIC' ? 'PRIVATE' : 'PUBLIC',
        });
      } finally {
        setBusy(false);
      }
    };

    const handleDelete = async () => {
      setBusy(true);
      try {
        await onDeletePhoto(photo.id);
        setConfirmDelete(false);
      } finally {
        setBusy(false);
      }
    };

    return (
      <>
        <aside className="fixed top-[calc(var(--app-header-height)+0.5rem)] right-4 bottom-24 w-[min(420px,calc(100vw-2rem))] z-30 bg-[#111923]/96 border border-white/12 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
            <div className="text-xs text-slate-400 truncate flex items-center gap-1.5">
              <span>{photo.hasExifGps ? 'EXIF GPS 위치' : '지도 위치 지정'}</span>
              <span>·</span>
              <span className={photo.visibility === 'PUBLIC' ? 'text-sky-300' : 'text-amber-300'}>
                {photo.visibility === 'PUBLIC' ? '모두와 공유' : '나만 보기'}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="상세 패널 닫기"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto atlas-scroll p-5 space-y-5">
            <div className="relative group rounded-xl overflow-hidden bg-[#0B1117] border border-white/10 aspect-[4/3]">
              <img
                src={photo.photoUrl}
                alt={photo.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                aria-label="사진 크게 보기"
                className="absolute bottom-2.5 right-2.5 p-2 rounded-lg bg-black/70 text-white hover:bg-black/90 transition-colors"
              >
                <Maximize2 className="w-4 h-4" />
              </button>
            </div>

            <StarRatingBar
              ratingAvg={photo.ratingAvg}
              ratingCount={photo.ratingCount}
              ratingSum={photo.ratingSum}
              myRating={photo.myRating}
              disabled={busy}
              onRate={async (stars) => {
                setBusy(true);
                try {
                  await onRatePhoto(photo.id, stars);
                } finally {
                  setBusy(false);
                }
              }}
            />

            {editing ? (
              <div className="space-y-3">
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#0B1117] border border-white/15 rounded-lg text-white"
                />
                <textarea
                  rows={4}
                  value={editMemo}
                  onChange={(e) => setEditMemo(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[#0B1117] border border-white/15 rounded-lg text-slate-200 resize-none"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 text-xs text-slate-400 hover:text-white"
                  >
                    취소
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={saveEdit}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-400 text-slate-950 rounded-md"
                  >
                    <Check className="w-3.5 h-3.5" />
                    저장
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-display text-lg font-semibold text-white leading-snug">{photo.title}</h3>
                  {isMine && (
                    <button
                      type="button"
                      onClick={startEdit}
                      aria-label="일지 수정"
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-1.5 text-xs text-slate-400">
                  <User className="w-3.5 h-3.5" />
                  <span>{isMine ? `${photo.authorName} (내 기록)` : `공유자 · ${photo.authorName}`}</span>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                  {photo.memo || '작성된 여행 메모가 없습니다.'}
                </p>
              </div>
            )}

            <div className="pt-4 border-t border-white/10 space-y-2 text-xs">
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-400">위치 · 해발</span>
                <span className="font-mono-tabular">
                  {formatCoordinates(photo.lat, photo.lng)} · {Math.round(photo.elevation)}m
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-400">지역 · 스팟</span>
                <span>
                  {photo.regionName}
                  {linkedPlace ? ` · ${linkedPlace.name}` : ''}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-300">
                <span className="text-slate-400">촬영 일시</span>
                <span className="font-mono-tabular">{formatKoreanDate(photo.takenAt || photo.createdAt)}</span>
              </div>
              {photo.cameraModel && (
                <div className="flex items-center justify-between text-slate-300">
                  <span className="text-slate-400 flex items-center gap-1">
                    <Camera className="w-3.5 h-3.5" />
                    카메라
                  </span>
                  <span className="font-mono-tabular">
                    {photo.cameraModel}
                    {photo.exifAperture ? ` · ${photo.exifAperture}` : ''}
                    {photo.exifIso ? ` · ISO ${photo.exifIso}` : ''}
                  </span>
                </div>
              )}
            </div>

            {linkedPlace && (
              <div className="pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => onAddPhotoAtPlace(linkedPlace.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/8 hover:bg-white/14 text-slate-100 rounded-lg border border-white/10 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>{linkedPlace.name}에 내 사진 올려 별점 1위 도전</span>
                </button>
              </div>
            )}

            {isMine && (
              <div className="pt-4 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-300">지도 공개 설정</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={toggleVisibility}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors ${
                      photo.visibility === 'PUBLIC'
                        ? 'bg-sky-400/15 border-sky-400/40 text-sky-200 hover:bg-sky-400/25'
                        : 'bg-white/5 border-white/15 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {photo.visibility === 'PUBLIC' ? (
                      <>
                        <Globe className="w-3.5 h-3.5" />
                        모두와 공유 중 (비공개로 전환)
                      </>
                    ) : (
                      <>
                        <Lock className="w-3.5 h-3.5" />
                        나만 보기 (모두에게 공유하기)
                      </>
                    )}
                  </button>
                </div>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 text-xs text-rose-300 hover:text-rose-200"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>이 사진 기록 삭제</span>
                  </button>
                ) : (
                  <div className="bg-rose-500/10 border border-rose-400/30 rounded-xl p-3 space-y-2">
                    <p className="text-xs text-rose-200">선택한 여행 사진과 지도 마커를 삭제할까요?</p>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-2.5 py-1 text-xs text-slate-300 hover:text-white"
                      >
                        취소
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDelete}
                        className="px-3 py-1 text-xs font-semibold bg-rose-500 text-white rounded-md hover:bg-rose-400"
                      >
                        삭제 확인
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </aside>

        {lightboxOpen && (
          <div
            onClick={() => setLightboxOpen(false)}
            className="fixed inset-0 z-50 bg-black/92 flex items-center justify-center p-6"
          >
            <button
              type="button"
              onClick={() => setLightboxOpen(false)}
              aria-label="확대 닫기"
              className="fixed top-5 right-5 p-2.5 rounded-full bg-white/10 text-white hover:bg-white/20"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={photo.photoUrl}
              alt={photo.title}
              className="max-w-full max-h-[88vh] rounded-xl object-contain shadow-2xl"
            />
          </div>
        )}
      </>
    );
  }

  // Place / Global Spot / Festival / Beach / Mountain / Museum selected
  const place = selected.data;
  const spotTypeMeta = getSpotTypeMeta(
    place.spotType || inferSpotType(place.category, place.name, place.isUserCreated),
  );
  const themeMeta = getThemeMeta(place.theme || inferSpotTheme(place.category, place.name));
  const basePoint = place.pointValue ?? 100;
  const topPhoto = sortedPlacePhotos[0] || null;
  const otherPhotos = sortedPlacePhotos.slice(1);

  return (
    <aside className="fixed top-[calc(var(--app-header-height)+0.5rem)] right-4 bottom-24 w-[min(430px,calc(100vw-2rem))] z-30 bg-[#111923]/96 border border-white/12 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
        <div className={`text-xs font-medium truncate ${spotTypeMeta.accentText}`}>
          {place.country && place.country !== '대한민국' ? `${place.country} · ` : ''}
          {place.province} · {place.cityName} · {spotTypeMeta.shortLabel}
          {place.isPromoted ? ' · 커뮤니티 홍보' : ''}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="상세 패널 닫기"
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto atlas-scroll p-5 space-y-5">
        {/* Title & Coordinates */}
        <div>
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-display text-xl font-semibold text-white leading-snug">{place.name}</h3>
            <span className="font-mono-tabular text-xs font-semibold text-amber-300 shrink-0 pt-1">
              +{basePoint}P
            </span>
          </div>
          <p className="text-xs font-mono-tabular text-slate-400 mt-1">
            {formatCoordinates(place.lat, place.lng)} · {themeMeta.shortLabel} · {place.specialtyMaterial}
          </p>
          <p className="text-xs text-emerald-300/90 mt-1">
            현장 1.5km 내 GPS 사진 인증 시 +{basePoint + 50}P 스탬프 적립
          </p>
        </div>

        {/* Aerial 3D & Top Satellite Camera Actions */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onFlyAerialView(place)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/35 rounded-xl transition-colors"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>3D 항공뷰 비행</span>
          </button>
          <button
            type="button"
            onClick={() => onFlyTopView(place)}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white/8 hover:bg-white/15 text-slate-200 border border-white/12 rounded-xl transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-emerald-300" />
            <span>위성 실사 탑뷰</span>
          </button>
        </div>

        {/* Description, Origin Legend & Event Schedule */}
        <div className="space-y-3">
          <p className="text-sm text-slate-200 leading-relaxed">{place.description}</p>

          {place.originStory && (
            <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3.5 space-y-1.5">
              <div className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                <span>유래 · 전설</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{place.originStory}</p>
            </div>
          )}

          {place.eventInfo && (
            <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3.5 space-y-1">
              <div className="text-xs font-semibold text-sky-300 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>행사 · 방문 포인트</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{place.eventInfo}</p>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => onAddPhotoAtPlace(place.id)}
          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-slate-950 bg-amber-400 hover:bg-amber-300 rounded-xl transition-colors"
        >
          <MapPin className="w-4 h-4" />
          <span>직접 찍은 사진 올려 별점 1위 도전하기</span>
        </button>

        {/* Star-Rated Photo Ranking for this Place */}
        <div className="pt-4 border-t border-white/10 space-y-3">
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-400" />
              <span>이 명소 별점 랭킹 사진 ({sortedPlacePhotos.length})</span>
            </div>
            <span className="text-[11px] text-slate-400">별점 높은 순</span>
          </div>

          {!topPhoto ? (
            <p className="text-xs text-slate-500">
              아직 등록된 현장 사진이 없습니다. 첫 번째 사진으로 1위를 선점해 보세요.
            </p>
          ) : (
            <div className="space-y-3">
              {/* #1 Best Shot Hero Card */}
              <div className="rounded-xl overflow-hidden bg-[#0B1117] border border-amber-400/45">
                <button
                  type="button"
                  onClick={() => onSelectPhoto(topPhoto)}
                  className="w-full text-left block group"
                >
                  <div className="relative aspect-[16/10] w-full overflow-hidden">
                    <img
                      src={topPhoto.photoUrl}
                      alt={topPhoto.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent p-3 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-semibold text-amber-300 font-mono-tabular">
                          1위 베스트 사진 · {topPhoto.ownerKey === viewerKey ? '내 기록' : topPhoto.authorName}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">{topPhoto.title}</div>
                      </div>
                      <div className="text-xs font-mono-tabular font-semibold text-amber-300 flex items-center gap-1 shrink-0">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        <span>{(topPhoto.ratingAvg ?? 0).toFixed(1)}</span>
                        <span className="text-slate-300 font-normal">({topPhoto.ratingSum ?? 0}★)</span>
                      </div>
                    </div>
                  </div>
                </button>
                <div className="px-3 py-2 flex items-center justify-between border-t border-white/8 text-[11px]">
                  <span className="text-slate-400">빠른 별점 주기</span>
                  <div className="flex items-center gap-1">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true);
                          try {
                            await onRatePhoto(topPhoto.id, s);
                          } finally {
                            setBusy(false);
                          }
                        }}
                        aria-label={`1위 사진에 ${s}점 주기`}
                        className="p-1 hover:bg-white/10 rounded"
                      >
                        <Star
                          className={`w-3.5 h-3.5 ${
                            (topPhoto.myRating ?? 0) >= s
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-600 hover:text-amber-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {otherPhotos.map((ev, idx) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => onSelectPhoto(ev)}
                  className="w-full flex items-center gap-3 p-2.5 rounded-xl bg-[#0B1117] hover:bg-white/5 border border-white/10 text-left transition-colors"
                >
                  <span className="text-xs font-mono-tabular font-semibold text-slate-400 w-5 text-center shrink-0">
                    {idx + 2}
                  </span>
                  <img
                    src={ev.photoUrl}
                    alt={ev.title}
                    referrerPolicy="no-referrer"
                    className="w-16 h-12 rounded-lg object-cover shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-slate-100 truncate">{ev.title}</div>
                    <div className="text-[11px] text-slate-400 mt-0.5 truncate">
                      {ev.ownerKey === viewerKey ? '내 기록' : ev.authorName} ·{' '}
                      <span className="text-amber-300 font-mono-tabular">
                        ★{(ev.ratingAvg ?? 0).toFixed(1)} ({ev.ratingSum ?? 0}★)
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
