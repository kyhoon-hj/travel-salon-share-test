import {FeaturePicker} from './FeaturePicker';
import {G1Illustration,growthArtwork} from './G1Illustration';
import { apiFetch } from '../utils/api';
import { lazy,Suspense,useEffect,useRef,useState } from 'react';
import { X,MapPin } from 'lucide-react';
import { OBJECT_KINDS,STAR_THRESHOLDS,type ObjectKind } from './communityObjects';
import { getTravelerKey } from '../utils/traveler';
import { loadTravelMap } from './mapLoader';
import { clearPendingPurchase,readPendingPurchase,savePendingPurchase,type PendingPurchase } from './pendingPurchase';
import type { Coord } from './types';
import type { StoryPlace } from './travelPlaces';
const TravelMap=lazy(loadTravelMap);
type PointEntry={id:string;delta:number;kind:string;label:string;createdAt:string};
type Wallet={balance:number;history:PointEntry[];historyHasMore:boolean;historyNextOffset:number};
const kindLabel=(kind:string)=>({event_budget:'선물 예치',event_gift:'선물 수령',event_refund:'선물 반환',test_credit:'테스트 지급',purchase:'건물 구매',ad:'광고 보상',GPS_STAMP:'촬영 위치 인증',SPOT_DISCOVERY:'새 장소 발견',PHOTO_SHARE:'사진 공유',RATING_BONUS:'사진 추천',SPOT_REGISTER:'장소 등록'}[kind]||'여행 활동');
const formatDate=(value:string)=>new Intl.DateTimeFormat('ko',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Asia/Seoul'}).format(new Date(value));
export default function ObjectShop({center,onClose,onPlaced,initialKind}:{center:Coord;onClose:()=>void;onPlaced:(p:StoryPlace)=>void;initialKind?:ObjectKind}){
  const viewer=useRef(getTravelerKey());
  const [wallet,setWallet]=useState<Wallet|null>(null),[kind,setKind]=useState<ObjectKind>(initialKind||'landmark'),[name,setName]=useState(''),[description,setDescription]=useState(''),[draft,setDraft]=useState<Coord|null>(initialKind?center:null);
  const [step,setStep]=useState<'choose'|'place'|'confirm'>(initialKind?'place':'choose'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[owned,setOwned]=useState<StoryPlace[]>([]),[historyBusy,setHistoryBusy]=useState(false);
  const [pending,setPending]=useState(()=>readPendingPurchase(viewer.current));
  const purchaseLock=useRef(false);
  const spec=OBJECT_KINDS[kind],headers={'X-Traveler-Key':viewer.current};
  const [features,setFeatures]=useState<string[]>([]);
  const [quiz,setQuiz]=useState(false),[gift,setGift]=useState(false);
  const [question,setQuestion]=useState(''),[answer,setAnswer]=useState('');
  const [points,setPoints]=useState('50'),[slots,setSlots]=useState('10');
  const offer=kind==='event' && (quiz||gift) ? {
    question:quiz?question.trim():'',answer:quiz?answer.trim():'',
    points:gift?Number(points):0,slots:gift?Number(slots):0
  }:undefined;
  const validOffer=!offer || ((!quiz || !!offer.question && !!offer.answer) &&
    (!gift || Number.isInteger(offer.points) && offer.points>=1 && offer.points<=10000 &&
    Number.isInteger(offer.slots) && offer.slots>=1 && offer.slots<=100));
  const budget=offer?offer.points*offer.slots:0, total=spec.price+budget;
  useEffect(()=>{
    const controller=new AbortController();
    void Promise.all([apiFetch('/api/v2/wallet',{headers,signal:controller.signal}),apiFetch('/api/v2/objects?mine=true',{headers,signal:controller.signal})]).then(async([w,o])=>{
      if(!w.ok||!o.ok)throw Error();const [a,b]=await Promise.all([w.json(),o.json()]);if(!controller.signal.aborted){setWallet(a);setOwned(b.places)}
    }).catch(()=>{if(!controller.signal.aborted)setError('포인트를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.')});return()=>controller.abort();
  },[]);
  async function historyMore(){
    if(!wallet||historyBusy)return;setHistoryBusy(true);setError('');
    try{const r=await apiFetch('/api/v2/wallet?offset='+wallet.historyNextOffset,{headers,signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error();const next:Wallet=await r.json();
      setWallet(old=>old?{...next,history:[...old.history,...next.history.filter(e=>!old.history.some(p=>p.id===e.id))]}:next);
    }catch{setError('포인트 내역을 불러오지 못했어요. 다시 눌러 주세요.')}finally{setHistoryBusy(false)}
  }
  async function purchase(){
    if(purchaseLock.current||(!pending&&!draft))return;purchaseLock.current=true;setBusy(true);setError('');
    try{
      const input:PendingPurchase=pending||{kind,name,description,...(kind==='food'?{features}:{}),offer,...draft!,authorName:'여행자',requestId:crypto.randomUUID()};
      // Persist before sending; after a lost response reuse the same transaction even across app restarts.
      savePendingPurchase(viewer.current,input);setPending(input);
      let receipt:{place?:StoryPlace;balance?:number}|null=null;
      if(pending){
        const lookup=await apiFetch('/api/v2/purchases/'+encodeURIComponent(input.requestId),{headers,signal:AbortSignal.timeout(15000)});
        if(lookup.ok)receipt=await lookup.json();else if(lookup.status!==404)throw Error('구매 내역 확인이 지연되고 있어요. 다시 눌러 주세요.');
      }
      if(!receipt){
        const r=await apiFetch('/api/v2/objects',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify(input),signal:AbortSignal.timeout(15000)});
        const data=await r.json();
        if(!r.ok){
          if(r.status===400){clearPendingPurchase(viewer.current);setPending(null);}
          throw Error(data.error||'구매 내역 확인이 필요해요. 다시 눌러 주세요.');
        }
        receipt=data;
      }
      if(!receipt?.place)throw Error('설치한 장소를 확인하고 있어요. 다시 눌러도 중복 차감되지 않아요.');
      clearPendingPurchase(viewer.current);setPending(null);onPlaced(receipt.place);
    }catch(e){setError(e instanceof Error&&e.name!=='TimeoutError'&&e.name!=='TypeError'?e.message:'연결이 잠시 끊겼어요. 구매 확인을 다시 눌러 주세요. 중복 차감되지 않아요.')}
    finally{purchaseLock.current=false;setBusy(false)}
  }
  return <div className="sheet-backdrop"><section className="sheet object-shop" role="dialog" aria-modal="true" aria-label="여행 건물 상점">
    <header className="sheet-header"><h2>{step==='choose'?'나의 여행 건물':step==='place'?'어디에 세울까요?':'구매 전 확인'}</h2><button className="icon-button" aria-label="건물 상점 닫기" disabled={busy} onClick={onClose}><X/></button></header>
    <div className="point-wallet"><span>사용 가능한 여행 포인트</span><strong>{wallet?wallet.balance.toLocaleString():'—'} P</strong></div>
    {pending&&<section className="purchase-pending" aria-live="polite"><strong>{pending.name} · 구매 확인이 필요해요</strong><p>이전에 요청한 구매를 이어서 확인해요. 포인트는 한 번만 사용돼요.</p><button className="primary full" disabled={busy} onClick={()=>void purchase()}>{busy?'구매 확인 중…':'구매 확인하고 이어가기'}</button></section>}
    {step==='choose'?<>
      <p>좋아하는 장소에 건물을 세우고, 여행자들의 추천으로 키워요.</p>
      <div className="object-catalog">{Object.entries(OBJECT_KINDS).map(([id,item])=><button key={id} aria-pressed={kind===id} disabled={!!pending} onClick={()=>setKind(id as ObjectKind)}><G1Illustration name={growthArtwork(id,1)}/><strong>{item.name}</strong><small>{item.price} P</small></button>)}</div>
      <div className="object-levels"><strong>추천으로 빛나는 별 다섯</strong>{STAR_THRESHOLDS.map((n,i)=><div key={n}><span>{'★'.repeat(i+1)}</span><span>{n.toLocaleString()} 추천 · {spec.ranks[i]}</span></div>)}</div>
      <button className="primary full" disabled={!!pending||!wallet||wallet.balance<spec.price} onClick={()=>{setError('');setStep('place')}}>{pending?'이전 구매를 먼저 확인해 주세요':wallet&&wallet.balance<spec.price?'포인트를 더 모아 주세요':`${spec.name} ${spec.price}P · 위치 고르기`}</button>
      <p className="privacy-note">사진 공유와 여행 활동으로 포인트를 모아요. 처음 설치하면 등급 대기, 첫 추천부터 별이 생겨요.</p>
      <details className="point-history"><summary>포인트 적립·사용 내역</summary>
        {!wallet?<p>내역을 불러오는 중…</p>:!wallet.history.length?<p>여행을 기록하면 첫 포인트가 쌓여요.</p>:<ul>{wallet.history.map(entry=><li key={entry.id}><div><strong>{entry.kind==='test_credit'?'지도 테스트 포인트':entry.label}</strong><small>{kindLabel(entry.kind)} · {formatDate(entry.createdAt)}</small></div><b className={entry.delta>0?'is-credit':''}>{entry.delta>0?'+':''}{entry.delta.toLocaleString()} P</b></li>)}</ul>}
        {wallet?.historyHasMore&&<button className="secondary full" disabled={historyBusy} onClick={()=>void historyMore()}>{historyBusy?'불러오는 중…':'이전 내역 더 보기'}</button>}
      </details>
      {owned.length>0&&<><h3>내가 세운 장소</h3><div className="owned-objects">{owned.map(p=><button key={p.id} onClick={()=>onPlaced(p)}><G1Illustration name={growthArtwork(p.communityObject!.kind,p.communityObject!.level)}/><strong>{p.name}</strong><small>{p.communityObject!.rank} · 추천 {p.communityObject!.votes}</small></button>)}</div></>}
    </>:step==='place'?<>
      <label>장소 이름<input maxLength={60} value={name} onChange={e=>setName(e.target.value)} placeholder="여행자에게 소개할 이름"/></label>
      <p className="registration-price">{spec.name} 등록 · {spec.price}P <small>첫 추천부터 별이 생겨요.</small></p>
      <label>소개글 <small>선택 · {description.length}/500</small><textarea maxLength={500} value={description} onChange={e=>setDescription(e.target.value)} placeholder="어떤 곳인가요? 추천하는 이유나 방문 팁을 짧게 남겨 주세요."/></label>
      {kind==='food' && <FeaturePicker value={features} onChange={setFeatures}/>}
      {kind==='event' && <fieldset className="event-options"><legend>참여 방식 · 선택</legend>
        <label><input type="checkbox" checked={quiz} onChange={e=>setQuiz(e.target.checked)}/>퀴즈 미션</label>
        {quiz && <><label>미션 질문<input maxLength={160} value={question} onChange={e=>setQuestion(e.target.value)} placeholder="예: 이곳의 마스코트 이름은?"/></label>
          <label>정답<input maxLength={60} value={answer} onChange={e=>setAnswer(e.target.value)}/></label></>}
        <label><input type="checkbox" checked={gift} onChange={e=>setGift(e.target.checked)}/>포인트 선물</label>
        {gift && <><label>1인당 포인트 (1~10,000P)<input type="number" inputMode="numeric" min={1} max={10000} value={points} onChange={e=>setPoints(e.target.value)}/></label>
          <label>선착순 인원 (1~100명)<input type="number" inputMode="numeric" min={1} max={100} value={slots} onChange={e=>setSlots(e.target.value)}/></label>
          {validOffer && <p>선물 예산 {budget.toLocaleString()}P · 종료 시 남은 포인트 반환</p>}</>}
      </fieldset>}
      <p><MapPin size={18}/> 지도를 움직여 원하는 위치를 눌러 주세요.</p><div className="object-pick-map"><Suspense fallback={<p>지도를 여는 중…</p>}><TravelMap compact center={center} draft={draft} onPick={setDraft}/></Suspense></div>
      {draft&&<small>선택한 위치 {draft.lat.toFixed(5)}, {draft.lng.toFixed(5)}</small>}
      <button className="primary full" disabled={!draft||!name.trim()||!validOffer} onClick={()=>setStep('confirm')}>설치 내용 확인</button><button className="text-button" onClick={()=>setStep('choose')}>건물 다시 고르기</button>
    </>:<>
      <div className="purchase-review"><G1Illustration name={growthArtwork(kind,0)}/><h3>{name}</h3><p>{description||'여행자와 함께 키워가는 장소'}</p>{kind==='food' && features.length>0 && <p>{features.join(' · ')}</p>}
        {offer?.question && <p>퀴즈 미션 · {offer.question}</p>}
        {budget>0 && <p>등록 {spec.price}P + 선물 {offer!.points}P × {offer!.slots}명</p>}
        <strong>{total.toLocaleString()} P 사용 → {Math.max(0,(wallet?.balance||0)-total).toLocaleString()} P 남음</strong></div>
      <p>이름·이야기·위치가 공유 지도에 공개돼요. 구매하는 것은 앱 속 지도 오브젝트예요.</p>
      {!pending&&<button className="primary full" disabled={busy||!wallet||wallet.balance<total} onClick={()=>void purchase()}>{busy?'설치 중…':wallet&&wallet.balance<total?`${(total-wallet.balance).toLocaleString()}P가 더 필요해요`:`${total}P로 구매하고 설치`}</button>}
      <button className="text-button" disabled={busy||!!pending} onClick={()=>setStep('place')}>돌아가서 수정</button>
    </>}
    {error&&<p role="alert" className="inline-error">{error}</p>}
  </section></div>;
}
