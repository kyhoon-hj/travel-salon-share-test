import { useMemo, useState } from 'react';
import { Award, Camera, CheckCircle2, Compass, MapPin, Plus, Sparkles, Users } from 'lucide-react';
import type { ExplorationEntry, TravelerRewards } from '../types/world';
import { formatCoordinates } from '../utils/exif';
import { SPOT_THEMES, SPOT_TYPES, getSpotTypeMeta, getThemeMeta, getTravelerLevel, type SpotThemeId, type SpotTypeId } from '../utils/themes';

interface ExplorationCodexViewProps {
  exploration: ExplorationEntry[];
  rewards: TravelerRewards;
  onFlyToPlace: (placeId: string, lat: number, lng: number) => void;
  onAddPhotoAtPlace: (placeId: string) => void;
  onOpenNewSpotModal: () => void;
}

export function ExplorationCodexView({
  exploration,
  rewards,
  onFlyToPlace,
  onAddPhotoAtPlace,
  onOpenNewSpotModal,
}: ExplorationCodexViewProps) {
  const [selectedTheme, setSelectedTheme] = useState<'all' | SpotThemeId>('all');
  const [selectedType, setSelectedType] = useState<'all' | SpotTypeId>('all');
  const [filterKey, setFilterKey] = useState<string>('all');

  const provinces = useMemo(() => {
    const set = new Set<string>();
    for (const e of exploration) {
      if (e.country === '대한민국') set.add(e.province);
    }
    return ['all', 'korea', 'global', 'unstamped', 'promo', ...Array.from(set)];
  }, [exploration]);

  const themeProgress = useMemo(() => {
    return SPOT_THEMES.map((theme) => {
      const items = exploration.filter((e) => e.theme === theme.id);
      const stamped = items.filter((e) => e.stampedByMe).length;
      const total = items.length;
      const pct = total > 0 ? Math.round((stamped / total) * 100) : 0;
      return { theme, stamped, total, pct };
    });
  }, [exploration]);

  const filtered = useMemo(() => {
    return exploration.filter((e) => {
      if (selectedTheme !== 'all' && e.theme !== selectedTheme) return false;
      if (selectedType !== 'all' && e.spotType !== selectedType) return false;
      if (filterKey === 'korea') return e.country === '대한민국';
      if (filterKey === 'global') return e.country !== '대한민국';
      if (filterKey === 'unstamped') return !e.stampedByMe;
      if (filterKey === 'promo') return e.isPromoted || e.isUserCreated;
      if (filterKey !== 'all' && e.province !== filterKey) return false;
      return true;
    });
  }, [exploration, selectedTheme, selectedType, filterKey]);

  const stats = useMemo(() => {
    return {
      totalSpots: exploration.length,
      userSpots: exploration.filter((e) => e.isUserCreated).length,
      spotsWithPhotos: exploration.filter((e) => e.photoCount > 0).length,
      totalPhotos: exploration.reduce((sum, e) => sum + e.photoCount, 0),
    };
  }, [exploration]);

  const levelInfo = useMemo(() => getTravelerLevel(rewards.totalPoints), [rewards.totalPoints]);
  const prevThreshold =
    levelInfo.level === 5 ? 1500 : levelInfo.level === 4 ? 800 : levelInfo.level === 3 ? 400 : levelInfo.level === 2 ? 150 : 0;
  const levelSpan = Math.max(1, levelInfo.nextThreshold - prevThreshold);
  const levelPct = Math.min(100, Math.round(((rewards.totalPoints - prevThreshold) / levelSpan) * 100));

  return (
    <div className="fixed inset-x-0 top-[var(--app-header-height)] bottom-0 z-20 bg-[#0B1117]/95 overflow-y-auto atlas-scroll">
      <div className="max-w-6xl mx-auto px-6 py-8 space-y-7">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <h1 className="font-display text-2xl md:text-3xl font-semibold text-white">
              전세계 · 대한민국 테마별 스팟 도감
            </h1>
            <p className="text-sm text-slate-400 mt-1.5">
              행사·해수욕장·산·박물관·유산 등 타입과 테마별로 전세계 명소를 탐색하고, 현장 GPS 사진으로 스탬프 포인트를 모으세요.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenNewSpotModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-400 hover:bg-emerald-300 text-slate-950 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>특정 지역 공유 스팟 등록 (+80P)</span>
          </button>
        </div>

        {/* Traveler Level & Points Banner */}
        <div className="bg-[#141C24] border border-amber-400/25 rounded-2xl p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-amber-400/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                <Award className="w-6 h-6 text-amber-300" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono-tabular font-semibold text-amber-300">
                    Lv.{levelInfo.level}
                  </span>
                  <h2 className="font-display text-lg font-semibold text-white">{levelInfo.title}</h2>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  현장 EXIF GPS 사진 인증 시 명소 기본 포인트 + 50P 보너스 · 다음 레벨까지{' '}
                  <span className="font-mono-tabular text-amber-200">
                    {Math.max(0, levelInfo.nextThreshold - rewards.totalPoints)}P
                  </span>
                </p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 sm:gap-5 shrink-0">
              <div className="bg-[#0B1117] border border-white/10 rounded-xl px-4 py-2.5">
                <div className="text-[11px] text-slate-400">누적 포인트</div>
                <div className="font-mono-tabular text-xl font-semibold text-amber-300 mt-0.5">
                  {rewards.totalPoints}P
                </div>
              </div>
              <div className="bg-[#0B1117] border border-white/10 rounded-xl px-4 py-2.5">
                <div className="text-[11px] text-slate-400">스탬프 수집</div>
                <div className="font-mono-tabular text-xl font-semibold text-emerald-300 mt-0.5">
                  {rewards.stampedCount} / {stats.totalSpots}
                </div>
              </div>
              <div className="bg-[#0B1117] border border-white/10 rounded-xl px-4 py-2.5">
                <div className="text-[11px] text-slate-400">GPS 현장 인증</div>
                <div className="font-mono-tabular text-xl font-semibold text-sky-300 mt-0.5">
                  {rewards.gpsVerifiedCount}곳
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="h-2 w-full rounded-full bg-[#0B1117] overflow-hidden border border-white/5">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${levelPct}%` }}
              />
            </div>
            {rewards.recentStamps.length > 0 && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-[11px] text-slate-400">
                <span className="text-slate-300 font-medium inline-flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-300" />
                  최근 적립:
                </span>
                {rewards.recentStamps.slice(0, 4).map((stamp) => (
                  <span key={stamp.id} className="font-mono-tabular text-slate-300">
                    {stamp.placeName}{' '}
                    <span className="text-emerald-300">+{stamp.pointsEarned}P</span>
                    {stamp.stampType === 'GPS_STAMP' ? ' (GPS)' : ''}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Theme Collection Strip */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold tracking-wider uppercase text-slate-300 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-sky-300" />
              <span>테마별 도감 컬렉션</span>
            </h2>
            {selectedTheme !== 'all' && (
              <button
                type="button"
                onClick={() => setSelectedTheme('all')}
                className="text-xs text-sky-300 hover:text-sky-200"
              >
                전체 테마 보기
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {themeProgress.map(({ theme, stamped, total, pct }) => {
              const active = selectedTheme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => setSelectedTheme(active ? 'all' : theme.id)}
                  className={`text-left rounded-xl p-3.5 border transition-colors flex flex-col justify-between space-y-2.5 ${
                    active
                      ? 'bg-[#192431] border-amber-400/60 shadow-lg'
                      : 'bg-[#141C24] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`text-xs font-semibold ${theme.accentText}`}>
                        {theme.shortLabel}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-slate-300">
                        {stamped}/{total}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {theme.description}
                    </p>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#0B1117] overflow-hidden">
                    <div
                      className={`h-full ${theme.accentBar} transition-all duration-300`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Spot Type Filter Strip */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedType('all')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              selectedType === 'all'
                ? 'bg-amber-400 text-slate-950 border-amber-400'
                : 'bg-[#141C24] text-slate-300 border-white/10 hover:border-white/25'
            }`}
          >
            전체 타입
          </button>
          {SPOT_TYPES.map((st) => (
            <button
              key={st.id}
              type="button"
              onClick={() => setSelectedType(selectedType === st.id ? 'all' : st.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                selectedType === st.id
                  ? 'bg-sky-400 text-slate-950 border-sky-400 font-semibold'
                  : 'bg-[#141C24] text-slate-300 border-white/10 hover:border-white/25'
              }`}
            >
              {st.shortLabel}
            </button>
          ))}
        </div>

        {/* Province & Filter strip */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {provinces.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterKey(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                  filterKey === key
                    ? 'bg-slate-100 text-slate-950 border-slate-100'
                    : 'bg-[#141C24] text-slate-300 border-white/10 hover:border-white/25'
                }`}
              >
                {key === 'all'
                  ? '전세계 전체'
                  : key === 'korea'
                    ? '대한민국'
                    : key === 'global'
                      ? '해외 명소'
                      : key === 'unstamped'
                        ? '미획득 스팟'
                        : key === 'promo'
                          ? `커뮤니티 홍보 (${stats.userSpots})`
                          : key}
              </button>
            ))}
          </div>
          <div className="text-xs font-mono-tabular text-slate-400">
            표시 스팟 {filtered.length}곳 · 누적 사진 {stats.totalPhotos}장
          </div>
        </div>

        {/* Spots Grid */}
        {filtered.length === 0 ? (
          <div className="bg-[#141C24] border border-white/10 rounded-xl p-10 text-center space-y-2">
            <p className="text-sm text-slate-300">선택한 테마와 지역 조건에 맞는 스팟이 없습니다.</p>
            <button
              type="button"
              onClick={() => {
                setSelectedTheme('all');
                setSelectedType('all');
                setFilterKey('all');
              }}
              className="text-xs text-amber-300 hover:text-amber-200 underline"
            >
              필터 초기화
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((item) => {
              const typeMeta = getSpotTypeMeta(item.spotType);
              const themeMeta = getThemeMeta(item.theme);
              return (
                <div
                  key={item.placeId}
                  className={`bg-[#141C24] rounded-xl overflow-hidden flex flex-col justify-between border transition-colors ${
                    item.stampedByMe ? 'border-emerald-400/40' : 'border-white/10'
                  }`}
                >
                  {item.latestPhotoUrl && (
                    <div className="aspect-[16/9] w-full bg-[#0B1117] overflow-hidden">
                      <img
                        src={item.latestPhotoUrl}
                        alt={item.placeName}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="p-4 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="text-slate-400 truncate">
                          {item.country && item.country !== '대한민국' ? `${item.country} · ` : ''}
                          {item.province} · {item.cityName}
                        </span>
                        <span className={`font-medium shrink-0 ${typeMeta.accentText}`}>
                          {typeMeta.shortLabel}
                        </span>
                      </div>

                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-semibold text-white">{item.placeName}</h3>
                        {item.stampedByMe ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono-tabular font-semibold text-emerald-300 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            +{item.myPointsFromSpot}P
                          </span>
                        ) : (
                          <span className="text-[11px] font-mono-tabular font-semibold text-amber-300 shrink-0">
                            +{item.pointValue}P
                          </span>
                        )}
                      </div>

                      <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                        {item.originStory || item.description}
                      </p>
                      <div className="text-[11px] font-mono-tabular text-slate-500 truncate">
                        {themeMeta.shortLabel} · {formatCoordinates(item.lat, item.lng)} · {item.specialtyMaterial}
                      </div>
                    </div>

                    <div className="space-y-3 pt-3 border-t border-white/8">
                      <div className="flex items-center justify-between text-xs">
                        <span
                          className={
                            item.photoCount > 0
                              ? 'text-amber-300 flex items-center gap-1'
                              : 'text-slate-500 flex items-center gap-1'
                          }
                        >
                          <Camera className="w-3.5 h-3.5" />
                          <span>공유 사진 {item.photoCount}장</span>
                        </span>
                        <span className="text-slate-400 flex items-center gap-1">
                          <Users className="w-3.5 h-3.5" />
                          <span>{item.isUserCreated ? `등록: ${item.createdBy}` : item.category}</span>
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onFlyToPlace(item.placeId, item.lat, item.lng)}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white/8 hover:bg-white/15 text-slate-100 rounded-lg transition-colors"
                        >
                          <MapPin className="w-3.5 h-3.5 text-sky-400" />
                          3D 지도 보기
                        </button>
                        <button
                          type="button"
                          onClick={() => onAddPhotoAtPlace(item.placeId)}
                          className={`flex-1 px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                            item.stampedByMe
                              ? 'bg-emerald-400/12 hover:bg-emerald-400/20 text-emerald-200 border-emerald-400/30'
                              : 'bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 border-amber-400/30'
                          }`}
                        >
                          {item.stampedByMe ? '+ 사진 추가 (+40P)' : '+ 사진 인증'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
