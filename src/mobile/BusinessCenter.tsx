import {lazy,Suspense,useEffect,useRef,useState,type FormEvent} from 'react';
import {Camera,Check,ChevronLeft,ChevronRight,Inbox,MapPin,Plus,Store,X} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {getTravelerKey} from '../utils/traveler';
import {BUSINESS_COVER_LIMIT,BUSINESS_ITEM_LIMIT,BUSINESS_MEDIA_LIMITS,BUSINESS_KINDS,BUSINESS_STATUS,isNaverPlaceUrl,type BusinessDetails,type BusinessDraft,type BusinessMediaInput,type BusinessMediaKind,type BusinessRecord} from './businessTypes';
import {BusinessDetailsEditor,initialBusinessDetails} from './BusinessDetailsEditor';
import {BusinessDetailsPanel} from './BusinessDetailsPanel';
import {BusinessDraftCover} from './BusinessDraftCover';
import {FeaturePicker} from './FeaturePicker';
import {loadTravelMap} from './mapLoader';
import {shareImage} from './shareSelection';
import {pickTossPhotos} from './tossAlbum';
import type {Coord} from './types';
import {canBookBusiness,type RequestMode} from './businessRequestTypes';

const TravelMap=lazy(loadTravelMap);
const steps=['기본 정보','방문 안내','검토 요청'] as const;
type ListFilter='all'|'published'|'pending';
type Props={center:Coord;country?:string;timeZone?:string;currency?:BusinessDetails['currency'];photoSpace?:string|null;onClose:()=>void;onChanged:()=>void;onRequests:()=>void};
const intakeLabels={off:'접수 중지',ask:'문의만 받기',book:'문의와 예약 요청 받기'} as const;

function asDataUrl(file:Blob) {
  return new Promise<string>((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(Error('사진을 읽지 못했어요.'));
    reader.onload=()=>typeof reader.result==='string'?resolve(reader.result):reject(Error('사진을 읽지 못했어요.'));
    reader.readAsDataURL(file);
  });
}
async function preparePhoto(file:File,maxEdge:number){
  if(file.size>20*1024*1024)throw Error('20MB 이하 사진을 선택해 주세요.');
  let image=await shareImage(file,maxEdge,.82);
  if(image.size>BUSINESS_COVER_LIMIT)image=await shareImage(file,Math.round(maxEdge*.75),.72);
  if(image.size>BUSINESS_COVER_LIMIT)throw Error('더 작은 사진을 선택해 주세요.');
  return asDataUrl(image);
}
const mediaLabel={gallery:'매장 사진',menu:'메뉴판 사진'} as const;

export default function BusinessCenter({center,country='대한민국',timeZone='Asia/Seoul',currency='KRW',photoSpace=null,onClose,onChanged,onRequests}:Props){
  const blank=():BusinessDraft=>({name:'',kind:'음식점',description:'',address:'',country,lat:center.lat,lng:center.lng,phone:'',hours:'',website:'',
    ownerContact:'',ownershipNote:'',proofUrl:'',details:initialBusinessDetails(timeZone,currency)});
  const [records,setRecords]=useState<BusinessRecord[]>([]),[filter,setFilter]=useState<ListFilter>('all');
  const [editing,setEditing]=useState<BusinessRecord|null|false>(false),[draft,setDraft]=useState(blank),[step,setStep]=useState(0);
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[loadFailed,setLoadFailed]=useState(false);
  const [error,setError]=useState(''),[saved,setSaved]=useState(''),[consent,setConsent]=useState(false),[withdrawId,setWithdrawId]=useState('');
  const [pinConfirmed,setPinConfirmed]=useState(false),[cover,setCover]=useState<string|null|undefined>();
  const [picking,setPicking]=useState(false);
  const [media,setMedia]=useState<BusinessMediaInput[]>([]);
  const [ocrProgress,setOcrProgress]=useState<number|null>(null),[ocrNotice,setOcrNotice]=useState('');
  const [menuNeedsReview,setMenuNeedsReview]=useState(false),[menuReviewed,setMenuReviewed]=useState(false);
  const [intakeId,setIntakeId]=useState(''),[intakeMode,setIntakeMode]=useState<RequestMode>('off');
  const viewer=useRef(getTravelerKey()),requestId=useRef(crypto.randomUUID());
  const sheet=useRef<HTMLElement>(null),photoInput=useRef<HTMLInputElement>(null);
  const photoRequest=useRef(0);
  useEffect(()=>()=>{photoRequest.current++;},[]);
  const patch=(data:Partial<BusinessDraft>)=>setDraft(current=>({...current,...data}));
  function go(next:number){setStep(next);sheet.current?.scrollTo({top:0});}
  async function api(path:string,init:RequestInit={}){
    const response=await apiFetch('/api/v2/businesses'+path,{...init,
      headers:{'Content-Type':'application/json','X-Traveler-Key':viewer.current,...init.headers},signal:AbortSignal.timeout(15000)},photoSpace);
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'요청을 처리하지 못했어요.');
    return data;
  }
  async function load(){
    setLoading(true);setLoadFailed(false);
    try{const data=await api('/mine');setRecords(data.businesses);}
    catch(error){setLoadFailed(true);setError((error as Error).message);}
    finally{setLoading(false);}
  }
  useEffect(()=>{void load()},[]);
  function start(record:BusinessRecord|null){
    setEditing(record);setDraft(record?{...record.draft,details:record.draft.details??initialBusinessDetails(timeZone,currency)}:blank());
    requestId.current=crypto.randomUUID();setError('');setSaved('');setConsent(false);setWithdrawId('');setCover(undefined);setPinConfirmed(!!record);
    setMedia(record?.draftMedia??[]);setOcrNotice('');setMenuNeedsReview(false);setMenuReviewed(false);
    go(0);
  }
  function leaveForm(){setEditing(false);setError('');sheet.current?.scrollTo({top:0});}
  async function selectCover(pick:()=>Promise<File|undefined>){
    if(picking||busy)return;
    setPicking(true);setError('');
    const version=++photoRequest.current;
    try{
      const file=await pick();if(!file||version!==photoRequest.current)return;
      const url=await preparePhoto(file,1200);
      if(version===photoRequest.current)setCover(url);
    }catch(error){if(version===photoRequest.current)setError(error instanceof Error&&error.message?'대표 사진을 준비하지 못했어요. '+error.message:'대표 사진을 준비하지 못했어요.');}
    finally{if(version===photoRequest.current)setPicking(false);}
  }
  function chooseCover(){
    if(photoSpace===null){photoInput.current?.click();return;}
    void selectCover(async()=>(await pickTossPhotos(1))[0]);
  }
  async function addPhotos(kind:BusinessMediaKind,pick:()=>Promise<File[]>){
    if(fieldsetDisabled)return;
    setPicking(true);setError('');
    const version=++photoRequest.current;
    try{
      const selected=await pick(),available=BUSINESS_MEDIA_LIMITS[kind]-media.filter(item=>item.kind===kind).length;
      if(selected.length>available)throw Error(`${mediaLabel[kind]}은 ${available}장 더 넣을 수 있어요.`);
      const added:BusinessMediaInput[]=[];
      for(const file of selected)added.push({kind,image:await preparePhoto(file,kind==='menu'?2200:1400)});
      if(version===photoRequest.current)setMedia(current=>[...current,...added]);
    }catch(error){if(version===photoRequest.current)setError((error as Error).message||'사진을 준비하지 못했어요.');}
    finally{if(version===photoRequest.current)setPicking(false);}
  }
  async function readMenu(){
    if(fieldsetDisabled||!media.some(item=>item.kind==='menu'))return;
    setOcrProgress(0);setOcrNotice('');setError('');
    const version=++photoRequest.current;
    const details=draft.details!;
    try{
      const {readMenuPhotos}=await import('./menuOcr');
      const images:Blob[]=[];
      for(const item of media.filter(item=>item.kind==='menu')){
        const response='image' in item?await fetch(item.image):await apiFetch(`/api/v2/businesses/${editing&&editing.id}/draft-media/${item.key}`,
          {headers:{'X-Traveler-Key':viewer.current},signal:AbortSignal.timeout(10000)},photoSpace);
        if(!response.ok)throw Error('메뉴판 사진을 불러오지 못했어요.');
        images.push(await response.blob());
      }
      const recognized=await readMenuPhotos(images,value=>{if(version===photoRequest.current)setOcrProgress(value);});
      if(version!==photoRequest.current)return;
      const normalize=(name:string)=>name.normalize('NFKC').replace(/\s+/g,'').toLowerCase();
      const existing=new Set(details.items.map(item=>normalize(item.name)));
      const unique=recognized.filter(item=>!existing.has(normalize(item.name)));
      const next=unique.slice(0,BUSINESS_ITEM_LIMIT-details.items.length);
      if(!next.length){setOcrNotice(recognized.length?'새로 채울 메뉴가 없어요. 이미 적은 메뉴와 최대 등록 개수를 확인해 주세요.':'메뉴명과 가격을 읽지 못했어요. 글자가 잘 보이는 사진을 올리거나 아래에 직접 적어 주세요.');return;}
      patch({details:{...details,items:[...details.items,...next]}});
      setMenuNeedsReview(true);setMenuReviewed(false);
      setOcrNotice(`메뉴 ${next.length}개를 아래에 채웠어요. 이름과 가격을 확인해 주세요.`+
        (next.length<unique.length?` 메뉴는 최대 ${BUSINESS_ITEM_LIMIT}개까지 등록할 수 있어요.`:''));
    }catch{if(version===photoRequest.current)setError('메뉴판을 읽지 못했어요. 다시 시도하거나 메뉴를 직접 적어 주세요.');}
    finally{if(version===photoRequest.current)setOcrProgress(null);}
  }
  async function submit(event:FormEvent){
    event.preventDefault();
    if(fieldsetDisabled||editing===false)return;
    setError('');
    if(step===0){
      if(!pinConfirmed){setError('지도에 표시할 위치를 확인해 주세요.');return;}
      if(draft.naverPlaceUrl?.trim()&&!isNaverPlaceUrl(draft.naverPlaceUrl.trim())){setError('네이버 플레이스에서 복사한 HTTPS 공유 링크를 입력해 주세요.');return;}
      go(1);return;
    }
    if(step===1){
      if(menuNeedsReview&&!menuReviewed){setError('읽어 온 메뉴명과 가격을 확인해 주세요.');return;}
      if(draft.kind==='행사'&&draft.details?.eventStart&&draft.details.eventEnd&&draft.details.eventEnd<=draft.details.eventStart){
        setError('행사 종료는 시작보다 뒤여야 해요.');return;
      }
      go(2);return;
    }
    if(!consent)return;
    setBusy(true);
    try{
      const wasPublic=!!editing?.published;
      await api(editing?'/'+editing.id:'',{method:editing?'PUT':'POST',
        body:JSON.stringify({draft,cover,media,requestId:requestId.current,revision:editing?editing.revision:undefined})});
      setFilter('all');leaveForm();
      setSaved(wasPublic?'수정 내용을 제출했어요. 승인 전까지 기존 안내가 공개돼요.':'등록 신청을 보냈어요. 운영 권한을 확인한 뒤 지도에 공개돼요.');
      await load();onChanged();
    }catch(error){setError((error as Error).message);}
    finally{setBusy(false);}
  }
  async function withdraw(record:BusinessRecord){
    setBusy(true);setError('');
    try{
      await api('/'+record.id+'/withdraw',{method:'POST',body:JSON.stringify({revision:record.revision})});
      setWithdrawId('');await load();onChanged();setSaved('지도 공개와 검토 요청을 중지했어요. 정보를 수정해 다시 제출할 수 있어요.');
    }catch(error){setError((error as Error).message);}
    finally{setBusy(false);}
  }
  async function saveIntake(record:BusinessRecord){
    setBusy(true);setError('');setSaved('');
    try{
      const result=await api('/'+record.id+'/request-settings',{method:'PUT',body:JSON.stringify({mode:intakeMode})}) as {mode:RequestMode};
      setRecords(old=>old.map(item=>item.id===record.id?{...item,requestMode:result.mode}:item));
      setIntakeId('');setSaved('접수 설정을 저장했어요.');sheet.current?.scrollTo({top:0});onChanged();
    }catch(error){setError((error as Error).message);}
    finally{setBusy(false);}
  }
  const published=records.filter(record=>record.published);
  const pending=records.filter(record=>record.status==='pending');
  const shown=filter==='published'?published:filter==='pending'?pending:records;
  const hasCover=!!cover||cover===undefined&&!!(editing&&editing.hasDraftCover);
  const coverPreview=cover?<img className="business-cover-image" src={cover} alt="등록할 대표 사진"/>:
    hasCover&&editing?<BusinessDraftCover path={'/api/v2/businesses/'+editing.id+'/draft-photo'} traveler={viewer.current} space={photoSpace}/>:null;
  const fieldsetDisabled=busy||picking||ocrProgress!==null;
  function mediaThumbnails(kind:BusinessMediaKind,removable=false){
    return <ul className="business-media-grid">{media.map((item,index)=>item.kind===kind&&<li key={index}>
      {'image' in item?<img src={item.image} alt={mediaLabel[kind]}/>:editing&&<BusinessDraftCover path={`/api/v2/businesses/${editing.id}/draft-media/${item.key}`} traveler={viewer.current} space={photoSpace} alt={mediaLabel[kind]}/>}
      {removable&&<button type="button" className="text-button" disabled={fieldsetDisabled} aria-label={`${mediaLabel[kind]} 삭제`} onClick={()=>setMedia(current=>current.filter((_,position)=>position!==index))}>삭제</button>}
    </li>)}</ul>;
  }
  function photoPicker(kind:BusinessMediaKind){
    const attached=media.filter(item=>item.kind===kind),limit=BUSINESS_MEDIA_LIMITS[kind];
    return <div className="business-media-picker">
      <strong className="business-sub-label">{mediaLabel[kind]} <small>{attached.length}/{limit}</small></strong>
      {!!attached.length&&mediaThumbnails(kind,true)}
      {photoSpace===null?<label className="secondary business-media-add"><Camera size={17}/>{mediaLabel[kind]} 추가
        <input type="file" multiple accept="image/*,.heic,.heif" disabled={fieldsetDisabled||attached.length>=limit} onChange={event=>{
          const files=Array.from(event.target.files??[]);event.target.value='';if(files.length)void addPhotos(kind,async()=>files);
        }}/>
      </label>:<button type="button" className="secondary" disabled={fieldsetDisabled||attached.length>=limit}
        onClick={()=>void addPhotos(kind,()=>pickTossPhotos(limit-attached.length))}><Camera size={17}/>{mediaLabel[kind]} 추가</button>}
    </div>;
  }
  return <div className="sheet-backdrop"><section ref={sheet} className="sheet business-center" role="dialog" aria-modal="true" aria-label="내 매장 등록과 관리">
    <header className="sheet-header"><div><h2>{editing===false?'사업자센터':editing?'장소 정보 수정':'내 장소 등록'}</h2>
      {editing===false&&<p>가게·숙소·행사를 등록하고 공개 상태를 확인해요.</p>}</div>
      <button className="icon-button" aria-label="매장 관리 닫기" disabled={fieldsetDisabled} onClick={onClose}><X/></button>
    </header>
    {saved&&<p role="status" className="business-success">{saved}</p>}
    {error&&<p role="alert" className="inline-error">{error}</p>}
    {editing===false?<div className="business-dashboard">
      <button className="primary full" disabled={busy} onClick={()=>start(null)}><Plus size={18}/>새 장소 등록</button>
      <button className="secondary full business-inbox-link" disabled={busy} onClick={onRequests}><Inbox size={18}/>받은 문의·예약</button>
      {loading?<p role="status">내 장소를 불러오는 중이에요.</p>:loadFailed?<button className="secondary full" onClick={()=>{setError('');void load();}}>목록 다시 불러오기</button>:<>
        {!!records.length&&<div className="business-summary" role="group" aria-label="공개 상태 필터">
          {([['all','전체',records.length],['published','공개 중',published.length],['pending','검토 중',pending.length]] as const).map(([key,label,count])=>
            <button key={key} type="button" aria-pressed={filter===key} onClick={()=>setFilter(key)}><span>{label}</span><strong>{count}</strong></button>)}
        </div>}
        {!shown.length?<div className="business-empty"><Store size={34}/><h3>{records.length?'해당 상태의 장소가 없어요':'운영하는 장소를 등록해 보세요'}</h3>
          {!records.length&&<p>운영 권한이 확인되면 사진과 방문 안내가 지도에 공개돼요.</p>}</div>:
          <div className="business-records">{shown.map(record=><article key={record.id}>
            <div className="business-record-top"><span className="business-kind">{record.draft.kind}</span><span className="business-status">{BUSINESS_STATUS[record.status]}
              {record.published&&record.status!=='approved'?' · 기존 정보 공개 중':''}</span></div>
            <h3>{record.draft.name}</h3><p>{record.draft.address}</p>
            {record.reviewNote&&<p className="business-review-note">{record.reviewNote}</p>}
            <button className="secondary full" disabled={busy} onClick={()=>start(record)}>정보 수정<ChevronRight size={17}/></button>
            {record.published&&(intakeId===record.id?<div className="request-intake">
              <label>지도 문의·예약 접수<select value={intakeMode} disabled={busy} onChange={event=>setIntakeMode(event.target.value as RequestMode)}>
                <option value="off">{intakeLabels.off}</option><option value="ask">{intakeLabels.ask}</option>
                {canBookBusiness(record.published.kind)&&<option value="book" disabled={!record.published.details?.timezone}>{intakeLabels.book}</option>}
              </select></label>
              {canBookBusiness(record.published.kind)&&!record.published.details?.timezone&&<p>예약 요청을 받으려면 현지 시간대가 승인되어야 해요.</p>}
              <div className="request-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>setIntakeId('')}>닫기</button><button type="button" className="primary" disabled={busy} onClick={()=>void saveIntake(record)}>접수 설정 저장</button></div>
            </div>:<button type="button" className="text-button" disabled={busy} onClick={()=>{setIntakeId(record.id);setIntakeMode(record.requestMode??'off');}}>접수 설정 · {intakeLabels[record.requestMode??'off']}</button>)}
            {record.status!=='withdrawn'&&(withdrawId===record.id?
              <div className="business-withdraw"><p>지도 공개와 검토 요청을 중지할까요?</p><button disabled={busy} onClick={()=>void withdraw(record)}>공개 중지</button><button disabled={busy} onClick={()=>setWithdrawId('')}>유지하기</button></div>:
              <button className="text-button" disabled={busy} onClick={()=>setWithdrawId(record.id)}>공개·신청 중지</button>)}
          </article>)}</div>}
      </>}
    </div>:<>
      <ol className="business-steps" aria-label="등록 진행 상태">{steps.map((label,index)=><li key={label} aria-current={index===step?'step':undefined}><span>{index<step?<Check size={15}/>:index+1}</span>{label}</li>)}</ol>
      <form onSubmit={submit}>
        {step===0&&<>
          <fieldset className="business-form-section" disabled={fieldsetDisabled}><legend>장소 소개</legend>
            <label>장소 종류<select value={draft.kind} onChange={event=>{
              const kind=event.target.value as BusinessDraft['kind'];
              setMenuNeedsReview(false);setMenuReviewed(false);setOcrNotice('');
              patch({kind,details:{...initialBusinessDetails(draft.details?.timezone??timeZone,draft.details?.currency??currency),languages:draft.details?.languages??[],
                visitNotes:draft.details?.visitNotes,bookingPolicy:draft.details?.bookingPolicy}});
            }}>{BUSINESS_KINDS.map(kind=><option key={kind}>{kind}</option>)}</select></label>
            <label>장소 이름<input required minLength={2} maxLength={60} value={draft.name} onChange={event=>patch({name:event.target.value})}/></label>
            <label>소개글<textarea required minLength={10} maxLength={500} value={draft.description} onChange={event=>patch({description:event.target.value})}
              placeholder="방문객에게 소개할 내용과 특별한 점을 10자 이상 적어 주세요."/><small>{draft.description.length}/500</small></label>
            <div>
              <strong className="business-sub-label">대표 사진 <small>선택</small></strong>
              {coverPreview}
              <input ref={photoInput} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={event=>{
                const file=event.target.files?.[0];event.target.value='';if(file)void selectCover(async()=>file);
              }}/>
              <div className="business-photo-actions"><button type="button" className="secondary" disabled={fieldsetDisabled} onClick={chooseCover}><Camera size={17}/>{picking?'사진을 준비하는 중…':hasCover?'사진 바꾸기':'대표 사진 추가'}</button>
                {hasCover&&<button type="button" className="text-button" disabled={fieldsetDisabled} onClick={()=>setCover(null)}>사진 제거</button>}</div>
            </div>
            {photoPicker('gallery')}
            <label>네이버 플레이스 링크<input type="url" maxLength={500} value={draft.naverPlaceUrl??''} onChange={event=>patch({naverPlaceUrl:event.target.value})}
              placeholder="https://naver.me/…" /><small>네이버 지도에서 매장 공유 링크를 복사해 주세요.</small></label>
          </fieldset>
          <fieldset className="business-form-section" disabled={fieldsetDisabled}><legend>방문 위치</legend>
            <div className="business-address-row"><label>나라<input required minLength={2} maxLength={60} value={draft.country} onChange={event=>{setPinConfirmed(false);patch({country:event.target.value});}}/></label>
              <label>주소<input required minLength={3} maxLength={200} value={draft.address} onChange={event=>{setPinConfirmed(false);patch({address:event.target.value});}}/></label></div>
            <div className="object-pick-map"><Suspense fallback={<p>위치 지도를 여는 중…</p>}><TravelMap compact center={draft} draft={draft} onPick={point=>{patch(point);setPinConfirmed(true);}}/></Suspense></div>
            <button type="button" className="secondary full" aria-pressed={pinConfirmed} onClick={()=>setPinConfirmed(true)}>{pinConfirmed?<Check size={17}/>:<MapPin size={17}/>}
              {pinConfirmed?'지도 위치 확인됨':'지도에서 이 위치로 등록'}</button>
          </fieldset>
        </>}
        {step===1&&<>
          <fieldset className="business-form-section" disabled={fieldsetDisabled}><legend>운영 정보</legend>
            <label>운영시간<input maxLength={160} value={draft.hours} onChange={event=>patch({hours:event.target.value})} placeholder="예: 화~일 10:00–19:00, 월요일 휴무"/></label>
            <label>공개 전화번호<input type="tel" maxLength={40} value={draft.phone} onChange={event=>patch({phone:event.target.value})} placeholder="선택"/></label>
            <label>공식 홈페이지<input type="url" maxLength={500} value={draft.website} onChange={event=>patch({website:event.target.value})} placeholder="https://"/></label>
          </fieldset>
          <FeaturePicker value={draft.features??[]} onChange={features=>patch({features})}/>
          {(draft.kind==='음식점'||draft.kind==='카페'||media.some(item=>item.kind==='menu'))&&<fieldset className="business-form-section" disabled={fieldsetDisabled}>
            <legend>메뉴판</legend>
            {photoPicker('menu')}
            {(draft.kind==='음식점'||draft.kind==='카페')&&media.some(item=>item.kind==='menu')&&<button type="button" className="secondary full" onClick={()=>void readMenu()}>메뉴명·가격 읽기</button>}
            {ocrProgress!==null&&<label className="business-ocr-status" role="status">메뉴판에서 글자를 읽고 있어요.<progress max={1} value={ocrProgress}/></label>}
            {ocrNotice&&<p className="business-ocr-status" role="status">{ocrNotice}</p>}
          </fieldset>}
          <BusinessDetailsEditor value={draft.details!} kind={draft.kind} onChange={details=>patch({details})} disabled={fieldsetDisabled}/>
          {menuNeedsReview&&<label className="business-consent"><input type="checkbox" checked={menuReviewed} disabled={fieldsetDisabled} onChange={event=>setMenuReviewed(event.target.checked)}/><span>읽어 온 메뉴 이름과 가격을 확인했어요.</span></label>}
        </>}
        {step===2&&<>
          <details className="business-preview"><summary>지도 공개 내용 미리 보기</summary>
            <h3>{draft.name}</h3>{coverPreview}<p>{draft.description}</p>
            {(['gallery','menu'] as const).map(kind=>media.some(item=>item.kind===kind)&&<div key={kind}><strong>{mediaLabel[kind]}</strong>{mediaThumbnails(kind)}</div>)}
            <BusinessDetailsPanel business={draft} links={false}/>
          </details>
          <fieldset className="business-form-section"><legend>운영 권한 확인 <small>관리자에게만 보여요</small></legend>
            <label>검토용 연락처<input required minLength={3} maxLength={120} value={draft.ownerContact} onChange={event=>patch({ownerContact:event.target.value})} placeholder="연락 가능한 이메일 또는 전화번호"/></label>
            <label>운영 권한을 확인할 방법<textarea required minLength={10} maxLength={500} value={draft.ownershipNote} onChange={event=>patch({ownershipNote:event.target.value})}
              placeholder="공식 채널, 위임 확인 방법이나 연락 가능한 시간을 적어 주세요. 주민등록번호는 입력하지 마세요."/></label>
            <label>확인용 공식 링크<input type="url" maxLength={500} value={draft.proofUrl} onChange={event=>patch({proofUrl:event.target.value})} placeholder="선택"/></label>
          </fieldset>
          <label className="business-consent"><input type="checkbox" required checked={consent} onChange={event=>setConsent(event.target.checked)}/>
            <span>이 장소의 운영자이거나 등록 권한을 위임받았으며, 승인 후 사진과 방문 안내를 지도에 공개하는 데 동의해요.</span></label>
        </>}
        <div className="business-wizard-actions"><button type="button" className="secondary" disabled={fieldsetDisabled} onClick={()=>{setError('');if(step)go(step-1);else leaveForm();}}>
          <ChevronLeft size={17}/>{step?'이전':'목록'}</button>
          <button className="primary" disabled={fieldsetDisabled||(step===2&&!consent)}>{busy?'제출 중…':step===2?'운영 권한 검토 요청':'다음'}{step<2&&<ChevronRight size={17}/>}</button></div>
      </form>
    </>}
  </section></div>;
}
