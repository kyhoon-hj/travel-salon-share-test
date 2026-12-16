import { useEffect, useRef, useState } from 'react';
import { CalendarDays, Camera, Check, History, MapPin, Route, Shuffle, X } from 'lucide-react';
import { G1Illustration } from './G1Illustration';
import { photoDay } from './timeline';
import { drawTravelMemory, travelPhotoTitle, type travelBookProgress } from './travelBookData';
import type { Moment } from './types';

const stampIcons = { 'first-photo': Camera, 'map-pin': MapPin, 'three-days': CalendarDays, route: Route };

export function TravelBook({ photos, progress, drawOnOpen, onClose, onAdd, onPhoto, onDay }: {
  photos: Moment[];
  progress: ReturnType<typeof travelBookProgress>;
  drawOnOpen: boolean;
  onClose: () => void;
  onAdd: () => void;
  onPhoto: (photo: Moment) => void;
  onDay: (day: string) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [memoryId, setMemoryId] = useState(() => drawOnOpen ? drawTravelMemory(photos)?.id : undefined);
  const memory = photos.find(photo => photo.id === memoryId);
  const day = memory ? photoDay(memory.takenAt) : '';
  const hasMap = progress.days.some(record => record.day === day && record.located > 0);

  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (previous instanceof HTMLElement && document.contains(previous)) previous.focus({ preventScroll: true });
    };
  }, []);

  return <dialog ref={dialog} className="travel-book-dialog" aria-labelledby="travel-book-title"
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className="travel-book-header">
      <G1Illustration name="collection_book"/>
      <h2 id="travel-book-title">여행 도감</h2>
      <button type="button" className="icon-button" aria-label="여행 도감 닫기" autoFocus onClick={onClose}><X size={22}/></button>
    </header>
    <div className="travel-book-pages">
      <section className="travel-book-memory" aria-labelledby="travel-memory-title">
        <h3 id="travel-memory-title">추억 뽑기</h3>
        {memory ? <>
          <div className="travel-memory-photo" key={memory.id}>
            <img src={memory.photoUrl} alt="" decoding="async"/>
          </div>
          <div className="travel-memory-caption" aria-live="polite">
            <strong>{travelPhotoTitle(memory)}</strong>
            {(day || memory.location) && <small>{[day ? day.replaceAll('-', '.') : '', memory.location].filter(Boolean).join(' · ')}</small>}
          </div>
          <div className="travel-book-actions">
            <button type="button" className="secondary" onClick={() => onPhoto(memory)}>사진 열기</button>
            {hasMap && <button type="button" className="secondary" onClick={() => onDay(day)}><History size={17}/>이날 지도 보기</button>}
          </div>
          {photos.length > 1 && <button type="button" className="primary full" onClick={() => setMemoryId(drawTravelMemory(photos, memoryId)?.id)}><Shuffle size={17}/>다른 추억 뽑기</button>}
        </> : <>
          <G1Illustration name="travel-rabbit" className="travel-book-rabbit"/>
          <p>{photos.length ? '내 사진에서 그날의 추억을 한 장 꺼내 봐요.' : '사진을 한 장 담으면 여기서 추억을 뽑을 수 있어요.'}</p>
          {photos.length ? <button type="button" className="primary full" onClick={() => setMemoryId(drawTravelMemory(photos)?.id)}><Shuffle size={17}/>추억 한 장 뽑기</button>
            : <button type="button" className="primary full" onClick={onAdd}><Camera size={17}/>사진 담기</button>}
        </>}
      </section>
      <section className="travel-book-stamps" aria-labelledby="travel-stamps-title">
        <h3 id="travel-stamps-title">여행 도장 <span>{progress.earned} / {progress.stamps.length}</span></h3>
        <ul>{progress.stamps.map(stamp => {
          const Icon = stampIcons[stamp.id];
          const earned = stamp.current === stamp.goal;
          return <li key={stamp.id} className={earned ? 'is-earned' : ''}>
            <span className="travel-stamp-icon" aria-hidden="true"><Icon size={22}/></span>
            <div><strong>{stamp.title}</strong><small>{stamp.hint}</small></div>
            <span className="travel-stamp-progress">{earned ? <><Check size={16}/>획득</> : `${stamp.current} / ${stamp.goal}`}</span>
          </li>;
        })}</ul>
        <p>내 사진 기록에 따라 도장이 채워져요.</p>
      </section>
    </div>
  </dialog>;
}
