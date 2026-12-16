import { apiFetch } from '../utils/api';
import { useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Globe, Images, Lock, MapPin, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { PhotoVisibility, Place, RewardSummary } from '../types/world';
import {
  findNearestPlace,
  formatCoordinates,
  formatKoreanDate,
  parsePhotoExif,
  type ParsedPhotoMetadata,
} from '../utils/exif';
import { getSavedTravelerName, saveTravelerName } from '../utils/traveler';
import { SPOT_TYPES, type SpotTypeId } from '../utils/themes';

interface PhotoJournalModalProps {
  isOpen: boolean;
  initialMode?: 'photo' | 'spot';
  isPickingLocation: boolean;
  places: Place[];
  initialPlaceId?: string | null;
  pickedLocation: { lng: number; lat: number; elevation: number } | null;
  viewerKey: string;
  onClose: () => void;
  onStartPickLocation: () => void;
  onSubmittedPhoto: (newPhotoId: string, lat: number, lng: number, rewardSummary?: RewardSummary) => void;
  onSubmittedBatch: (count: number, firstLat: number, firstLng: number, rewardSummary?: RewardSummary) => void;
  onSubmittedSpot: (newPlaceId: string, lat: number, lng: number, rewardSummary?: RewardSummary) => void;
}

interface DraftPhotoItem {
  localId: string;
  file: File;
  previewUrl: string;
  exif: ParsedPhotoMetadata;
  title: string;
  lat: string;
  lng: string;
  elevation: number;
  placeId: string;
  regionName: string;
}

const SPOT_CATEGORIES = SPOT_TYPES;

export function PhotoJournalModal({
  isOpen,
  initialMode = 'photo',
  isPickingLocation,
  places,
  initialPlaceId,
  pickedLocation,
  viewerKey,
  onClose,
  onStartPickLocation,
  onSubmittedPhoto,
  onSubmittedBatch,
  onSubmittedSpot,
}: PhotoJournalModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const spotFileInputRef = useRef<HTMLInputElement | null>(null);

  const [mode, setMode] = useState<'photo' | 'spot'>(initialMode);
  const [authorName, setAuthorName] = useState<string>(() => getSavedTravelerName());

  // Photo(s) draft state
  const [draftItems, setDraftItems] = useState<DraftPhotoItem[]>([]);
  const [pickingBatchIdx, setPickingBatchIdx] = useState<number | null>(null);
  const [parsingExif, setParsingExif] = useState(false);

  // Single photo fields
  const [title, setTitle] = useState('');
  const [memo, setMemo] = useState('');
  const [selectedPlaceId, setSelectedPlaceId] = useState<string>(initialPlaceId || '');
  const [lat, setLat] = useState<string>('');
  const [lng, setLng] = useState<string>('');
  const [elevation, setElevation] = useState<number>(0);
  const [regionName, setRegionName] = useState<string>('');
  const [visibility, setVisibility] = useState<PhotoVisibility>('PUBLIC');

  // Shared Spot / Community Promotion registration fields
  const [spotName, setSpotName] = useState('');
  const [spotType, setSpotType] = useState<SpotTypeId>('promo');
  const [spotCountry, setSpotCountry] = useState('대한민국');
  const [spotRegion, setSpotRegion] = useState('');
  const [spotTip, setSpotTip] = useState('');
  const [spotOriginStory, setSpotOriginStory] = useState('');
  const [spotEventInfo, setSpotEventInfo] = useState('');
  const [spotDesc, setSpotDesc] = useState('');
  const [spotPromoted, setSpotPromoted] = useState(true);
  const [spotFile, setSpotFile] = useState<File | null>(null);
  const [spotPreviewUrl, setSpotPreviewUrl] = useState<string | null>(null);
  const [spotExif, setSpotExif] = useState<ParsedPhotoMetadata | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg(null);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (initialPlaceId) {
      const p = places.find((item) => item.id === initialPlaceId);
      if (p) {
        setSelectedPlaceId(p.id);
        setLat(p.lat.toFixed(6));
        setLng(p.lng.toFixed(6));
        setRegionName(`${p.province} ${p.cityName}`);
      }
    }
  }, [initialPlaceId, places]);

  useEffect(() => {
    if (!pickedLocation) return;
    const nearest = findNearestPlace(pickedLocation.lat, pickedLocation.lng, places);
    const inferredRegion = nearest
      ? nearest.distanceKm <= 8
        ? `${nearest.place.province} ${nearest.place.cityName}`
        : `${nearest.place.province} ${nearest.place.cityName} 인근`
      : '대한민국';
    const inferredPlaceId = nearest && nearest.distanceKm <= 8 ? nearest.place.id : '';

    if (mode === 'photo' && draftItems.length > 1 && pickingBatchIdx !== null) {
      setDraftItems((prev) =>
        prev.map((item, idx) =>
          idx === pickingBatchIdx
            ? {
                ...item,
                lat: pickedLocation.lat.toFixed(6),
                lng: pickedLocation.lng.toFixed(6),
                elevation: pickedLocation.elevation,
                placeId: inferredPlaceId,
                regionName: inferredRegion,
              }
            : item,
        ),
      );
      setPickingBatchIdx(null);
      return;
    }

    setLat(pickedLocation.lat.toFixed(6));
    setLng(pickedLocation.lng.toFixed(6));
    setElevation(pickedLocation.elevation);
    setRegionName(inferredRegion);
    setSpotRegion(inferredRegion);
    if (inferredPlaceId) setSelectedPlaceId(inferredPlaceId);
  }, [pickedLocation, places, mode, draftItems.length, pickingBatchIdx]);

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList).slice(0, 20);
    setErrorMsg(null);
    setParsingExif(true);

    // Cleanup old previews
    for (const d of draftItems) URL.revokeObjectURL(d.previewUrl);

    const parsedItems: DraftPhotoItem[] = [];
    for (const file of files) {
      const objUrl = URL.createObjectURL(file);
      const exif = await parsePhotoExif(file);
      let itemLat = '';
      let itemLng = '';
      let itemElev = 0;
      let itemPlaceId = selectedPlaceId || '';
      let itemRegion = regionName || '';

      if (exif.hasExifGps && exif.lat !== null && exif.lng !== null) {
        itemLat = exif.lat.toFixed(6);
        itemLng = exif.lng.toFixed(6);
        itemElev = exif.elevation ?? 0;
        const nearest = findNearestPlace(exif.lat, exif.lng, places);
        if (nearest) {
          if (nearest.distanceKm <= 10) {
            itemPlaceId = nearest.place.id;
            itemRegion = `${nearest.place.province} ${nearest.place.cityName}`;
          } else {
            itemPlaceId = '';
            itemRegion = `${nearest.place.province} ${nearest.place.cityName} 인근`;
          }
        }
      }

      const cleanBaseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
      parsedItems.push({
        localId: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: objUrl,
        exif,
        title: cleanBaseName || (itemRegion ? `${itemRegion} 여행 사진` : '여행 순간'),
        lat: itemLat,
        lng: itemLng,
        elevation: itemElev,
        placeId: itemPlaceId,
        regionName: itemRegion || '대한민국',
      });
    }

    // Sort chronologically by EXIF takenAt when multiple photos are loaded
    parsedItems.sort((a, b) =>
      (a.exif.takenAt || '').localeCompare(b.exif.takenAt || ''),
    );

    setDraftItems(parsedItems);
    setParsingExif(false);

    if (parsedItems.length === 1) {
      const first = parsedItems[0];
      if (first.lat && first.lng) {
        setLat(first.lat);
        setLng(first.lng);
        setElevation(first.elevation);
        setSelectedPlaceId(first.placeId);
        setRegionName(first.regionName);
      }
      if (!title.trim() && first.regionName && first.regionName !== '대한민국') {
        setTitle(`${first.regionName} 여행 기록`);
      }
    }
  };

  const handleSpotFileSelected = async (chosen: File | null) => {
    if (!chosen) return;
    if (spotPreviewUrl) URL.revokeObjectURL(spotPreviewUrl);
    const objUrl = URL.createObjectURL(chosen);
    setSpotFile(chosen);
    setSpotPreviewUrl(objUrl);
    const parsed = await parsePhotoExif(chosen);
    setSpotExif(parsed);
    if (parsed.hasExifGps && parsed.lat !== null && parsed.lng !== null && !lat && !lng) {
      setLat(parsed.lat.toFixed(6));
      setLng(parsed.lng.toFixed(6));
      if (parsed.elevation !== null) setElevation(parsed.elevation);
      const nearest = findNearestPlace(parsed.lat, parsed.lng, places);
      if (nearest) {
        setSpotRegion(`${nearest.place.province} ${nearest.place.cityName}`);
      }
    }
  };

  const handlePlaceDropdown = (placeId: string) => {
    setSelectedPlaceId(placeId);
    const p = places.find((item) => item.id === placeId);
    if (p) {
      setLat(p.lat.toFixed(6));
      setLng(p.lng.toFixed(6));
      setRegionName(`${p.province} ${p.cityName}`);
    }
  };

  const resetAllDrafts = () => {
    for (const d of draftItems) URL.revokeObjectURL(d.previewUrl);
    if (spotPreviewUrl) URL.revokeObjectURL(spotPreviewUrl);
    setDraftItems([]);
    setTitle('');
    setMemo('');
    setSpotName('');
    setSpotTip('');
    setSpotOriginStory('');
    setSpotEventInfo('');
    setSpotDesc('');
    setSpotFile(null);
    setSpotPreviewUrl(null);
    setSpotExif(null);
    setPickingBatchIdx(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanAuthor = authorName.trim() || '여행자';
    saveTravelerName(cleanAuthor);

    if (mode === 'spot') {
      const numLat = Number(lat);
      const numLng = Number(lng);
      if (!spotName.trim()) {
        setErrorMsg('공유 스팟(마커) 이름을 입력해 주세요.');
        return;
      }
      if (!lat || !lng || Number.isNaN(numLat) || Number.isNaN(numLng)) {
        setErrorMsg('지도에서 공유 마커를 등록할 위치를 클릭해 주세요.');
        return;
      }

      setSubmitting(true);
      try {
        const typeMeta = SPOT_CATEGORIES.find((t) => t.id === spotType) || SPOT_CATEGORIES[6];
        const fd = new FormData();
        fd.append('name', spotName.trim());
        fd.append('category', typeMeta.label);
        fd.append('spotType', spotType);
        fd.append('country', spotCountry.trim() || '대한민국');
        fd.append('province', spotRegion.split(' ')[0] || '');
        fd.append('cityName', spotRegion || '대한민국');
        fd.append('specialtyMaterial', spotTip.trim() || '커뮤니티 추천 스팟');
        fd.append('description', spotDesc.trim());
        fd.append('originStory', spotOriginStory.trim());
        fd.append('eventInfo', spotEventInfo.trim());
        fd.append('isPromoted', String(spotPromoted));
        fd.append('lat', String(numLat));
        fd.append('lng', String(numLng));
        fd.append('elevation', String(elevation));
        fd.append('authorName', cleanAuthor);
        fd.append('ownerKey', viewerKey);
        if (spotFile) {
          fd.append('photo', spotFile);
          fd.append('hasExifGps', String(Boolean(spotExif?.hasExifGps)));
          if (spotExif?.cameraModel) fd.append('cameraModel', spotExif.cameraModel);
          if (spotExif?.takenAt) fd.append('takenAt', spotExif.takenAt);
        }

        const res = await apiFetch('/api/v2/places', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: fd,
        });
        const ct = res.headers.get('content-type') || '';
        const json = ct.includes('application/json') ? await res.json() : null;
        if (!json || !res.ok || !json.place) {
          throw new Error(json?.error || '공유 스팟 등록에 실패했습니다.');
        }
        resetAllDrafts();
        onSubmittedSpot(json.place.id, numLat, numLng, json.rewardSummary as RewardSummary | undefined);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '등록 중 오류가 발생했습니다.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Photo mode: Batch (2+) vs Single (0 or 1)
    if (draftItems.length > 1) {
      const missingCoord = draftItems.findIndex(
        (d) => !d.lat || !d.lng || Number.isNaN(Number(d.lat)) || Number.isNaN(Number(d.lng)),
      );
      if (missingCoord !== -1) {
        setErrorMsg(`${missingCoord + 1}번째 사진(${draftItems[missingCoord].title})의 위치를 지도에서 지정하거나 명소를 선택해 주세요.`);
        return;
      }

      setSubmitting(true);
      try {
        const fd = new FormData();
        const itemsPayload = draftItems.map((d) => {
          fd.append('photos', d.file);
          return {
            title: d.title.trim() || '여행 사진',
            memo: memo.trim(),
            lat: d.lat,
            lng: d.lng,
            elevation: String(d.elevation),
            placeId: d.placeId || 'none',
            regionName: d.regionName || '대한민국',
            visibility,
            authorName: cleanAuthor,
            ownerKey: viewerKey,
            hasExifGps: String(Boolean(d.exif.hasExifGps)),
            cameraModel: d.exif.cameraModel || undefined,
            exifIso: d.exif.exifIso ? String(d.exif.exifIso) : undefined,
            exifAperture: d.exif.exifAperture || undefined,
            exifFocalLength: d.exif.exifFocalLength || undefined,
            takenAt: d.exif.takenAt || undefined,
          };
        });
        fd.append('itemsJson', JSON.stringify(itemsPayload));

        const res = await apiFetch('/api/v2/photos/batch', {
          method: 'POST',
          headers: { Accept: 'application/json' },
          body: fd,
        });
        const ct = res.headers.get('content-type') || '';
        const json = ct.includes('application/json') ? await res.json() : null;
        if (!json || !res.ok) {
          throw new Error(json?.error || '일괄 업로드에 실패했습니다.');
        }
        const firstLat = Number(draftItems[0].lat);
        const firstLng = Number(draftItems[0].lng);
        const count = draftItems.length;
        resetAllDrafts();
        onSubmittedBatch(count, firstLat, firstLng, json.rewardSummary as RewardSummary | undefined);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : '일괄 저장 중 오류가 발생했습니다.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Single photo upload
    const numLat = Number(lat);
    const numLng = Number(lng);
    if (!title.trim()) {
      setErrorMsg('여행 사진 제목을 입력해 주세요.');
      return;
    }
    if (!lat || !lng || Number.isNaN(numLat) || Number.isNaN(numLng)) {
      setErrorMsg('EXIF GPS가 없다면 지도에서 위치를 찍거나 명소를 선택해 주세요.');
      return;
    }

    setSubmitting(true);
    try {
      const singleItem = draftItems[0] || null;
      const fd = new FormData();
      if (singleItem) fd.append('photo', singleItem.file);
      fd.append('title', title.trim());
      fd.append('memo', memo.trim());
      fd.append('lat', String(numLat));
      fd.append('lng', String(numLng));
      fd.append('elevation', String(elevation));
      fd.append('placeId', selectedPlaceId || 'none');
      fd.append('regionName', regionName || '대한민국');
      fd.append('visibility', visibility);
      fd.append('authorName', cleanAuthor);
      fd.append('ownerKey', viewerKey);
      fd.append('hasExifGps', String(Boolean(singleItem?.exif.hasExifGps)));
      if (singleItem?.exif.cameraModel) fd.append('cameraModel', singleItem.exif.cameraModel);
      if (singleItem?.exif.exifIso) fd.append('exifIso', String(singleItem.exif.exifIso));
      if (singleItem?.exif.exifAperture) fd.append('exifAperture', singleItem.exif.exifAperture);
      if (singleItem?.exif.exifFocalLength) fd.append('exifFocalLength', singleItem.exif.exifFocalLength);
      if (singleItem?.exif.takenAt) fd.append('takenAt', singleItem.exif.takenAt);

      const res = await apiFetch('/api/v2/photos', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: fd,
      });
      const ct = res.headers.get('content-type') || '';
      const json = ct.includes('application/json') ? await res.json() : null;
      if (!json || !res.ok || !json.photo) {
        throw new Error(json?.error || '서버 응답이 올바르지 않습니다.');
      }

      resetAllDrafts();
      onSubmittedPhoto(json.photo.id, numLat, numLng, json.rewardSummary as RewardSummary | undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen || isPickingLocation) return null;

  const hasValidCoord = lat !== '' && lng !== '' && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng));
  const singleDraft = draftItems.length === 1 ? draftItems[0] : null;
  const isBatch = draftItems.length > 1;
  const recognizedSingle = hasValidCoord
    ? findNearestPlace(Number(lat), Number(lng), places)
    : null;
  const batchRecognizedCount = isBatch
    ? draftItems.filter((item) => {
        if (!item.lat || !item.lng) return false;
        const n = findNearestPlace(Number(item.lat), Number(item.lng), places);
        return Boolean(n && n.distanceKm <= 1.5);
      }).length
    : 0;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-4">
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto atlas-scroll bg-[#111923] border border-white/12 rounded-2xl shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2 bg-[#0B1117] p-1 rounded-xl border border-white/10">
            <button
              type="button"
              onClick={() => {
                setMode('photo');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'photo' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Images className="w-3.5 h-3.5" />
              <span>내 폰 사진 올리기 (일괄 가능)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('spot');
                setErrorMsg(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                mode === 'spot' ? 'bg-emerald-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>특정 지역 공유 마커 등록</span>
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Nickname row */}
          <div className="flex items-center justify-between gap-4 bg-[#0B1117] border border-white/10 rounded-xl px-4 py-2.5">
            <label className="text-xs font-medium text-slate-300 shrink-0">작성자 닉네임</label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              placeholder="예: 여행자 민수"
              className="w-48 px-3 py-1 text-xs bg-[#141C24] border border-white/12 rounded-md text-slate-100 focus:outline-none focus:border-amber-400 text-right"
            />
          </div>

          {mode === 'photo' ? (
            <>
              {/* Multi-photo Dropzone */}
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (e.dataTransfer.files?.length) handleFilesSelected(e.dataTransfer.files);
                }}
                className="rounded-xl border border-dashed border-white/20 hover:border-amber-400/60 bg-[#0B1117] p-5 text-center cursor-pointer transition-colors"
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFilesSelected(e.target.files)}
                />
                {parsingExif ? (
                  <p className="text-xs text-amber-300">사진 EXIF GPS 및 촬영시각 분석 중...</p>
                ) : draftItems.length === 0 ? (
                  <div className="space-y-1.5 py-3">
                    <Upload className="w-7 h-7 text-amber-400 mx-auto" />
                    <p className="text-sm font-medium text-slate-200">
                      폰에서 찍은 사진 1장 또는 여러 장을 한 번에 선택하세요
                    </p>
                    <p className="text-xs text-slate-500">
                      EXIF GPS와 촬영 시각을 자동 추출하여 시간순 타임라인 이동 라인을 그려줍니다
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span className="font-medium text-amber-300">
                      {draftItems.length}장의 사진 선택됨 (클릭하여 다시 선택)
                    </span>
                    <span className="text-slate-400">
                      GPS 자동 인식 {draftItems.filter((d) => d.exif.hasExifGps).length} / {draftItems.length}
                    </span>
                  </div>
                )}
              </div>

              {isBatch ? (
                /* Batch Photo Timeline Preview List */
                <div className="space-y-2.5">
                  {batchRecognizedCount > 0 && (
                    <div className="bg-emerald-500/12 border border-emerald-400/35 rounded-xl px-3.5 py-2 text-xs text-emerald-200 flex items-center gap-2">
                      <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>
                        명소 반경 1.5km 내 사진 <strong className="font-mono-tabular">{batchRecognizedCount}장</strong> 자동 인식됨 · 등록 시 스탬프 포인트가 적립됩니다!
                      </span>
                    </div>
                  )}
                  <div className="space-y-2.5 max-h-64 overflow-y-auto atlas-scroll pr-1">
                    {draftItems.map((item, idx) => {
                      const hasItemCoord = item.lat !== '' && item.lng !== '';
                      const itemNearest = hasItemCoord
                        ? findNearestPlace(Number(item.lat), Number(item.lng), places)
                        : null;
                      const itemInSpot = itemNearest && itemNearest.distanceKm <= 1.5 ? itemNearest : null;
                      return (
                        <div
                          key={item.localId}
                          className="flex items-center gap-3 bg-[#0B1117] border border-white/10 rounded-xl p-2.5"
                        >
                          <div className="relative w-14 h-12 rounded-lg overflow-hidden shrink-0 bg-slate-900">
                            <img src={item.previewUrl} alt={item.title} className="w-full h-full object-cover" />
                            <span className="absolute top-0.5 left-0.5 px-1 text-[10px] font-mono-tabular font-bold bg-amber-400 text-slate-950 rounded">
                              {idx + 1}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0 space-y-1">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) =>
                                setDraftItems((prev) =>
                                  prev.map((d, i) => (i === idx ? { ...d, title: e.target.value } : d)),
                                )
                              }
                              className="w-full px-2 py-1 text-xs bg-[#141C24] border border-white/10 rounded text-white"
                            />
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]">
                              {hasItemCoord ? (
                                <span className="text-emerald-400 inline-flex items-center gap-1 font-mono-tabular">
                                  <CheckCircle2 className="w-3 h-3" />
                                  {item.exif.hasExifGps ? 'GPS 자동 추출' : '직접 지정됨'} ({item.regionName})
                                </span>
                              ) : (
                                <span className="text-rose-300">위치 미지정</span>
                              )}
                              {itemInSpot && (
                                <span className="text-amber-300 font-medium">
                                  · 명소 인식: {itemInSpot.place.name} (+
                                  {item.exif.hasExifGps
                                    ? (itemInSpot.place.pointValue ?? 100) + 50
                                    : Math.round((itemInSpot.place.pointValue ?? 100) * 0.6)}
                                  P)
                                </span>
                              )}
                              {item.exif.takenAt && (
                                <span className="text-slate-500 font-mono-tabular">
                                  · {formatKoreanDate(item.exif.takenAt)}
                                </span>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setPickingBatchIdx(idx);
                              onStartPickLocation();
                            }}
                            className="px-2.5 py-1.5 text-[11px] font-medium bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/30 rounded-lg shrink-0"
                          >
                            지도 찍기
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              URL.revokeObjectURL(item.previewUrl);
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx));
                            }}
                            aria-label="제외"
                            className="p-1.5 text-slate-500 hover:text-rose-300"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* Single Photo Preview & Telemetry */
                <>
                  {singleDraft && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="rounded-xl overflow-hidden bg-[#0B1117] border border-white/10 aspect-[4/3]">
                        <img
                          src={singleDraft.previewUrl}
                          alt="미리보기"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="bg-[#0B1117] border border-white/10 rounded-xl p-4 flex flex-col justify-between space-y-2 text-xs">
                        <div className="space-y-1.5">
                          <div className="flex justify-between">
                            <span className="text-slate-400">EXIF GPS</span>
                            <span className={singleDraft.exif.hasExifGps ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                              {singleDraft.exif.hasExifGps ? '자동 감지됨' : 'GPS 없음 · 수동 지정'}
                            </span>
                          </div>
                          {singleDraft.exif.cameraModel && (
                            <div className="flex items-center gap-1.5 text-slate-300">
                              <Camera className="w-3.5 h-3.5 text-slate-400" />
                              <span>{singleDraft.exif.cameraModel}</span>
                            </div>
                          )}
                          {singleDraft.exif.takenAt && (
                            <div className="text-slate-400">
                              촬영: {formatKoreanDate(singleDraft.exif.takenAt)}
                            </div>
                          )}
                        </div>
                        <div className="pt-2 border-t border-white/10 font-mono-tabular text-slate-300">
                          {hasValidCoord ? formatCoordinates(Number(lat), Number(lng)) : '아래에서 위치를 지정하세요'}
                        </div>
                      </div>
                    </div>
                  )}

                  {recognizedSingle && recognizedSingle.distanceKm <= 1.5 && (
                    <div className="bg-emerald-500/12 border border-emerald-400/35 rounded-xl px-4 py-2.5 text-xs text-emerald-200 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
                        <span>
                          {singleDraft?.exif.hasExifGps ? '현장 명소 GPS 자동 인식됨: ' : '명소 스팟 연결됨: '}
                          <strong className="text-white">{recognizedSingle.place.name}</strong> (
                          {Math.round(recognizedSingle.distanceKm * 1000)}m)
                        </span>
                      </div>
                      <span className="font-mono-tabular font-semibold text-amber-300 shrink-0">
                        +
                        {singleDraft?.exif.hasExifGps
                          ? (recognizedSingle.place.pointValue ?? 100) + 50
                          : Math.round((recognizedSingle.place.pointValue ?? 100) * 0.6)}
                        P 적립
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        랜드마크 · 스팟 연결 (선택)
                      </label>
                      <select
                        value={selectedPlaceId}
                        onChange={(e) => handlePlaceDropdown(e.target.value)}
                        className="w-full px-3 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
                      >
                        <option value="">직접 지정한 좌표 사용</option>
                        {places.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.province} {p.cityName} — {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">위치 지정</label>
                      <button
                        type="button"
                        onClick={onStartPickLocation}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-sky-500/15 hover:bg-sky-500/25 text-sky-200 border border-sky-400/35 transition-colors"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        <span>
                          {hasValidCoord
                            ? `위치 변경 (${Number(lat).toFixed(3)}, ${Number(lng).toFixed(3)})`
                            : '3D 지도에서 직접 위치 찍기'}
                        </span>
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">사진 제목</label>
                      <input
                        type="text"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder="예: 롯데월드타워 야경 뷰"
                        className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">지역명</label>
                      <input
                        type="text"
                        value={regionName}
                        onChange={(e) => setRegionName(e.target.value)}
                        placeholder="예: 서울특별시 송파구"
                        className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400"
                      />
                    </div>
                  </div>
                </>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">여행 메모</label>
                <textarea
                  rows={2}
                  value={memo}
                  onChange={(e) => setMemo(e.target.value)}
                  placeholder="함께 기록할 짧은 여행 메모나 팁을 남겨주세요."
                  className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-amber-400 resize-none"
                />
              </div>

              {/* Visibility Toggle */}
              <div className="bg-[#0B1117] border border-white/10 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-medium text-slate-300">공유 범위</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setVisibility('PUBLIC')}
                    className={`inline-flex items-center gap-1.5 py-1.5 px-3 text-xs rounded-md font-medium border transition-colors ${
                      visibility === 'PUBLIC'
                        ? 'bg-sky-400/15 border-sky-400/40 text-sky-200'
                        : 'border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    모두와 공유 (다른 사람도 볼 수 있음)
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibility('PRIVATE')}
                    className={`inline-flex items-center gap-1.5 py-1.5 px-3 text-xs rounded-md font-medium border transition-colors ${
                      visibility === 'PRIVATE'
                        ? 'bg-amber-400/15 border-amber-400/40 text-amber-200'
                        : 'border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Lock className="w-3.5 h-3.5" />
                    나만 보기
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Shared Regional Spot Registration Mode */
            <div className="space-y-4">
              <div className="bg-emerald-500/10 border border-emerald-400/30 rounded-xl px-4 py-3 text-xs text-emerald-200">
                국내외 행사·해수욕장·산·박물관이나 내가 알리고 싶은 특정 장소를 등록하면 전세계 지도에 공유되며 다른 여행자들도 별점 사진 경쟁에 참여할 수 있습니다.
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">장소 · 행사 이름</label>
                  <input
                    type="text"
                    value={spotName}
                    onChange={(e) => setSpotName(e.target.value)}
                    placeholder="예: 성수동 루프탑 노을 데크 / 지역 벚꽃축제"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">장소 타입</label>
                  <select
                    value={spotType}
                    onChange={(e) => setSpotType(e.target.value as SpotTypeId)}
                    className="w-full px-3 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400"
                  >
                    {SPOT_CATEGORIES.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">국가</label>
                  <input
                    type="text"
                    value={spotCountry}
                    onChange={(e) => setSpotCountry(e.target.value)}
                    placeholder="예: 대한민국 / 일본"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">지역명</label>
                  <input
                    type="text"
                    value={spotRegion}
                    onChange={(e) => setSpotRegion(e.target.value)}
                    placeholder="예: 서울 성동구 / 파리"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">지도 좌표 지정</label>
                  <button
                    type="button"
                    onClick={onStartPickLocation}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-400/35 transition-colors"
                  >
                    <MapPin className="w-3.5 h-3.5" />
                    <span>
                      {hasValidCoord
                        ? `${Number(lat).toFixed(3)}°N, ${Number(lng).toFixed(3)}°E`
                        : '3D 지도에서 위치 찍기'}
                    </span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">한 줄 홍보 · 뷰 포인트</label>
                  <input
                    type="text"
                    value={spotTip}
                    onChange={(e) => setSpotTip(e.target.value)}
                    placeholder="예: 해 질 무렵 주황빛 윤슬 명당"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">행사 일정 · 추천 시기</label>
                  <input
                    type="text"
                    value={spotEventInfo}
                    onChange={(e) => setSpotEventInfo(e.target.value)}
                    placeholder="예: 매년 4월 야간 조명 / 상시 개방"
                    className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">여행 정보 · 홍보 설명</label>
                <textarea
                  rows={2}
                  value={spotDesc}
                  onChange={(e) => setSpotDesc(e.target.value)}
                  placeholder="장소 소개, 주차·입장 정보, 추천 동선 등 커뮤니티에 알리고 싶은 내용을 적어주세요."
                  className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400 resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">유래 · 전설 · 숨은 이야기 (선택)</label>
                <textarea
                  rows={2}
                  value={spotOriginStory}
                  onChange={(e) => setSpotOriginStory(e.target.value)}
                  placeholder="지역에 전해지는 유래나 역사적 배경, 전설이 있다면 함께 기록해 주세요."
                  className="w-full px-3.5 py-2 text-sm bg-[#0B1117] border border-white/12 rounded-lg text-slate-100 focus:outline-none focus:border-emerald-400 resize-none"
                />
              </div>

              <label className="flex items-center justify-between bg-[#0B1117] border border-white/10 rounded-xl px-4 py-2.5 cursor-pointer">
                <span className="text-xs text-slate-200">여행 커뮤니티 장소 홍보 마커로 우선 노출하기</span>
                <input
                  type="checkbox"
                  checked={spotPromoted}
                  onChange={(e) => setSpotPromoted(e.target.checked)}
                  className="w-4 h-4 accent-emerald-400"
                />
              </label>

              <div
                onClick={() => spotFileInputRef.current?.click()}
                className="rounded-xl border border-dashed border-white/20 hover:border-emerald-400/60 bg-[#0B1117] p-4 flex items-center gap-4 cursor-pointer transition-colors"
              >
                <input
                  ref={spotFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleSpotFileSelected(e.target.files?.[0] || null)}
                />
                {spotPreviewUrl ? (
                  <img src={spotPreviewUrl} alt="스팟 대표 사진" className="w-20 h-14 rounded-lg object-cover shrink-0" />
                ) : (
                  <Upload className="w-6 h-6 text-emerald-400 shrink-0" />
                )}
                <div className="text-xs text-slate-300">
                  <div className="font-medium">스팟 대표 사진 함께 올리기 (선택)</div>
                  <div className="text-slate-500 mt-0.5">사진에 EXIF GPS가 있으면 스팟 위치가 자동으로 채워집니다</div>
                </div>
              </div>
            </div>
          )}

          {errorMsg && (
            <div className="text-xs text-rose-300 bg-rose-500/10 border border-rose-400/30 rounded-lg px-3.5 py-2.5">
              {errorMsg}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-300 hover:text-white rounded-lg hover:bg-white/5 transition-colors"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50 rounded-lg transition-colors ${
                mode === 'spot' ? 'bg-emerald-400 hover:bg-emerald-300' : 'bg-amber-400 hover:bg-amber-300'
              }`}
            >
              {submitting
                ? '저장 중...'
                : mode === 'spot'
                  ? '공유 마커 등록하기'
                  : isBatch
                    ? `${draftItems.length}장 타임라인에 한 번에 등록`
                    : '지도에 사진 등록하기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
