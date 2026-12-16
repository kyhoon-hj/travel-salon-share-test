import { useMemo, useState } from 'react';
import { Check, X } from 'lucide-react';
import { MAX_SHARE_SELECTION, selectedForSharing } from './shareSelection';
import type { Moment } from './types';
import { validCoord } from './types';
export default function ShareSheet({photos,ids,onToggle,onClose,onPublish,busy,progress}:{photos:Moment[];ids:string[];onToggle:(p:Moment)=>void;onClose:()=>void;onPublish:()=>void;busy:boolean;progress:number}) {
  const [limit,setLimit]=useState(60),[review,setReview]=useState(false);
  const eligible=useMemo(()=>photos.filter(p=>p.local&&!p.sharedId&&validCoord(p.lat,p.lng)),[photos]);
  const selected=selectedForSharing(photos,ids), shown=review?selected:eligible.slice(0,limit);
  return <div className="sheet-backdrop"><section className="sheet gallery-picker share-picker" role="dialog" aria-modal="true" aria-label="공유 마커 선택">
    <header className="sheet-header"><div><h2>{review?'공개할 순간 확인':'공유할 마커 고르기'}</h2><p>선택한 사진·이야기·촬영 장소만 공개해요.</p></div><button className="icon-button" aria-label="닫기" disabled={busy} onClick={onClose}><X/></button></header>
    <p className="privacy-note">선택하지 않은 사진은 내 기기에 남아요. 한 번에 {MAX_SHARE_SELECTION}개까지 고를 수 있어요.</p>
    <div className="gallery-photo-scroll"><div className="gallery-day-grid">{shown.map(p=><button className="gallery-photo" key={p.id} disabled={busy} aria-pressed={ids.includes(p.id)} aria-label={`${p.title} 공유 선택`} onClick={()=>onToggle(p)}><img src={p.photoUrl} alt="" loading="lazy" decoding="async"/><span className="gallery-check">{ids.includes(p.id)&&<Check size={16}/>}</span></button>)}</div>
      {!eligible.length&&<p>위치가 있는 내 사진을 지도에 담으면 여기서 고를 수 있어요.</p>}
      {!review&&eligible.length>limit&&<button className="secondary full gallery-load-more" disabled={busy} onClick={()=>setLimit(n=>n+60)}>사진 더 보기 ({Math.min(limit,eligible.length).toLocaleString()} / {eligible.length.toLocaleString()})</button>}
    </div>
    <footer className="gallery-pick-footer"><strong>{selected.length}개 선택{busy&&` · ${progress}개 공유 완료`}</strong><button className="primary full" disabled={busy||!selected.length} onClick={()=>review?onPublish():setReview(true)}>{busy?'공유하고 있어요…':review?`선택한 ${selected.length}개 공개하기`:'선택한 마커 확인'}</button>{review&&<button disabled={busy} className="text-button" onClick={()=>setReview(false)}>다시 고르기</button>}</footer>
  </section></div>;
}
