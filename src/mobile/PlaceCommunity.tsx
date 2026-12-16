import { apiFetch,apiAssetUrl } from '../utils/api';
import { useEffect, useRef, useState } from 'react';
import { pickTossPhotos } from './tossAlbum';
import PhotoReport from './PhotoReport';
import { Camera, Check, X, ThumbsUp } from 'lucide-react';
import type { StoryPlace } from './travelPlaces';
import { shareImage } from './shareSelection';
import { getTravelerKey } from '../utils/traveler';
import {TranslatableComment} from './DiaryTranslation';
import {type TravelLanguage} from './travelPreferences';
import type {ContentLanguage} from './contentTranslation';
import {galleryCopy,PlacePhotoViewer} from './PlacePhotoViewer';
const photoCopy={
  ko:{heading:'여행자들의 사진 이야기',share:'이곳에 사진 공유하기',recommend:'추천',recent:'최신순',popular:'추천순',empty:'아직 사진 이야기가 없어요. 첫 순간을 남겨 주세요.',posted:'추천했어요',loading:'사진 이야기를 불러오고 있어요…'},
  en:{heading:'Traveler photo stories',share:'Share photos here',recommend:'Recommend',recent:'Newest',popular:'Most recommended',empty:'No photo stories yet.',posted:'Recommended',loading:'Loading photo stories…'},
  ja:{heading:'旅行者のフォトストーリー',share:'ここで写真を共有',recommend:'おすすめ',recent:'新着順',popular:'おすすめ順',empty:'フォトストーリーはまだありません。',posted:'おすすめ済み',loading:'写真を読み込み中…'},
  'zh-Hans':{heading:'旅行者的照片故事',share:'在这里分享照片',recommend:'推荐',recent:'最新发布',popular:'推荐最多',empty:'暂无照片故事。',posted:'已推荐',loading:'正在加载照片故事…'},
  'zh-Hant':{heading:'旅客的照片故事',share:'在這裡分享照片',recommend:'推薦',recent:'最新發布',popular:'推薦最多',empty:'尚無照片故事。',posted:'已推薦',loading:'正在載入照片故事…'},
};
type Post={id:string;title:string;memo:string;photoUrl:string;authorName:string;createdAt:string;recommendationCount:number;recommendedByMe:boolean};
type Draft={id:string;blob:Blob;url:string};

export default function PlaceCommunity({place,photoSpace,language='ko',translationLanguage=language,onPublished,onBusy}:{place:StoryPlace;photoSpace:string|null;language?:TravelLanguage;translationLanguage?:ContentLanguage;onPublished:()=>void;onBusy:(busy:boolean)=>void}){
  const text=photoCopy[language];
  const [posts,setPosts]=useState<Post[]>([]),[total,setTotal]=useState(0),[more,setMore]=useState(false),[loading,setLoading]=useState(true);
  const [writing,setWriting]=useState(false),[drafts,setDrafts]=useState<Draft[]>([]),[memo,setMemo]=useState(''),[name,setName]=useState('여행자');
  const [busy,setBusy]=useState(false),[review,setReview]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
  const [sort,setSort]=useState<'recommended'|'recent'>('recommended'),[recommending,setRecommending]=useState<string|null>(null);
  const [albumError,setAlbumError]=useState('');
  const [photoId,setPhotoId]=useState<string|null>(null);
  const photoIndex=posts.findIndex(post=>post.id===photoId);
  useEffect(()=>{if(photoId&&photoIndex<0)setPhotoId(null);},[photoId,photoIndex]);
  const viewer=useRef(getTravelerKey()),recommendAbort=useRef<AbortController|null>(null);
  const input=useRef<HTMLInputElement>(null),urls=useRef<string[]>([]),abort=useRef<AbortController|null>(null),mounted=useRef(true),feedAbort=useRef<AbortController|null>(null);
  async function load(offset=0){
    feedAbort.current?.abort();const controller=new AbortController();feedAbort.current=controller;setLoading(true);
    try{const response=await apiFetch(`/api/v2/places/${encodeURIComponent(place.id)}/photos?offset=${offset}&sort=${sort}`,{headers:{'X-Traveler-Key':viewer.current},signal:controller.signal});if(!response.ok)throw Error();const data=await response.json();if(!mounted.current||controller.signal.aborted)return;setPosts(old=>offset?[...old,...data.photos]:data.photos);setTotal(data.total);setMore(data.hasMore);}
    catch{if(mounted.current&&!controller.signal.aborted)setError('사진 이야기를 불러오지 못했어요. 다시 눌러 주세요.');}
    finally{if(mounted.current&&!controller.signal.aborted)setLoading(false)}
  }
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;feedAbort.current?.abort();abort.current?.abort();recommendAbort.current?.abort();urls.current.forEach(URL.revokeObjectURL)}},[place.id]);
  useEffect(()=>{void load()},[place.id,sort]);
  useEffect(()=>{const timer=setInterval(()=>{if(!document.hidden&&!writing&&!recommending)void load()},30000);return()=>clearInterval(timer)},[place.id,sort,writing,recommending]);
  async function recommend(post:Post){
    if(recommending)return;setRecommending(post.id);setError('');
    const controller=new AbortController();recommendAbort.current=controller;
    try{const response=await apiFetch(`/api/v2/places/${encodeURIComponent(place.id)}/photos/${encodeURIComponent(post.id)}/recommendation`,{method:'PUT',headers:{'Content-Type':'application/json','X-Traveler-Key':viewer.current},body:JSON.stringify({recommended:!post.recommendedByMe}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)])});if(!response.ok)throw Error();if(!mounted.current)return;setMessage(post.recommendedByMe?'추천을 취소했어요.':sort==='recommended'?'추천했어요. 추천 많은 사진부터 보여드려요.':'추천했어요.');await load();}
    catch{if(mounted.current&&!controller.signal.aborted)setError('추천을 반영하지 못했어요. 다시 눌러 주세요.');}
    finally{if(mounted.current)setRecommending(null);}
  }
  function changeBusy(next:boolean){setBusy(next);onBusy(next)}
  async function select(files:FileList|File[]|null){
    if(!files?.length)return;changeBusy(true);setError('');setAlbumError('');setReview(false);setMessage(files.length>5?'한 번에 5장까지 올릴 수 있어 처음 5장을 선택했어요.':'');
    try{const selected:Draft[]=[];for(const file of Array.from(files).slice(0,5)){if(file.size>20*1024*1024)throw Error('사진은 한 장에 20MB까지 선택할 수 있어요.');const blob=await shareImage(file),url=URL.createObjectURL(blob);urls.current.push(url);selected.push({id:crypto.randomUUID(),blob,url})}if(mounted.current)setDrafts(selected);}
    catch(e){if(mounted.current)setError(e instanceof Error&&!(e instanceof DOMException)?e.message:'사진을 읽지 못했어요. JPG·PNG 사진으로 다시 골라 주세요.')}
    finally{if(mounted.current)changeBusy(false);if(input.current)input.current.value=''}
  }
  async function browse(){
    if(busy)return;
    if(photoSpace===null){input.current?.click();return;}
    changeBusy(true);
    setAlbumError('');
    try{
      const files=await pickTossPhotos(5);
      if(mounted.current && files.length)await select(files);
    }catch(error){
      if(mounted.current)setAlbumError((error as Error).message);
    }finally{
      if(mounted.current)changeBusy(false);
    }
  }
  async function publish(){
    if(!review||busy||!drafts.length)return;changeBusy(true);setError('');setMessage('');const chosen=[...drafts],ownerKey=getTravelerKey();let completed=0;
    abort.current=new AbortController();
    try{for(const draft of chosen){const form=new FormData();form.append('photo',draft.blob,'place-photo.jpg');Object.entries({context:'place-community',clientRecordId:draft.id,placeId:place.id,title:place.name,memo:memo.trim(),lat:String(place.lat),lng:String(place.lng),hasExifGps:'false',regionName:place.name,visibility:'PUBLIC',authorName:name.trim()||'여행자',ownerKey}).forEach(([k,v])=>form.append(k,v));
      const response=await apiFetch('/api/v2/photos',{method:'POST',body:form,headers:{'X-Photo-Record':encodeURIComponent(draft.id),'X-Traveler-Key':ownerKey},signal:AbortSignal.any([abort.current.signal,AbortSignal.timeout(60000)])},photoSpace);const value=await response.json();if(!response.ok||!value.photo?.id)throw Error(value.error||'사진을 공유하지 못했어요.');completed++;if(mounted.current)setDrafts(old=>old.filter(p=>p.id!==draft.id));}
      if(mounted.current){setWriting(false);setReview(false);setMemo('');setMessage(`${completed}장의 사진 이야기를 공유했어요.`)}
    }catch(e){if(mounted.current)setError(`${completed?`${completed}장은 공유했어요. 남은 사진만 다시 시도해 주세요. `:''}${e instanceof Error?e.message:'다시 시도해 주세요.'}`)}
    finally{if(mounted.current){changeBusy(false);await load();if(completed)onPublished()}}
  }
  return <section className="place-community" aria-label={text.heading}><div className="place-community-heading"><h3>{text.heading} <span>{total}</span></h3></div>
    <div className="chips place-post-sort" aria-label="사진 이야기 정렬"><button aria-pressed={sort==='recommended'} className={sort==='recommended'?'active':''} disabled={!!recommending} onClick={()=>setSort('recommended')}>{text.popular}</button><button aria-pressed={sort==='recent'} className={sort==='recent'?'active':''} disabled={!!recommending} onClick={()=>setSort('recent')}>{text.recent}</button></div>
    {!writing?<button className="primary full" onClick={()=>{setWriting(true);setError('');setAlbumError('');setMessage('')}}><Camera size={18}/>{text.share}</button>:<div className="place-post-compose"><header><strong>{review?'공유 전 확인':'사진과 짧은 이야기'}</strong><button className="icon-button" aria-label="사진 공유 작성 닫기" disabled={busy} onClick={()=>{setWriting(false);setReview(false)}}><X size={18}/></button></header>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={e=>void select(e.target.files)}/>
      <div className="place-post-preview">{drafts.map(d=><div key={d.id}><img src={d.url} alt="공유할 사진"/>{!review&&<button aria-label="선택한 사진 빼기" disabled={busy} onClick={()=>setDrafts(old=>old.filter(p=>p.id!==d.id))}><X size={15}/></button>}</div>)}</div>
      {!review?<><button className="secondary full" disabled={busy} onClick={()=>void browse()}>{busy?'사진을 준비하고 있어요…':drafts.length?'사진 다시 고르기': '사진 선택 · 최대 5장'}</button>{photoSpace!==null&&<button className="text-button full" disabled={busy} onClick={()=>input.current?.click()}>원본 파일에서 고르기</button>}{albumError&&<p role="alert" className="inline-error">{albumError}</p>}<label>이름<input aria-label="사진 이야기 작성자" maxLength={30} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/></label><textarea aria-label="명소에 남길 짧은 글" placeholder="이곳에서 좋았던 순간이나 여행 팁을 남겨요." maxLength={300} value={memo} disabled={busy} onChange={e=>setMemo(e.target.value)}/><small>{memo.length} / 300</small><button className="primary full" disabled={busy||!drafts.length} onClick={()=>{setReview(true);setError('')}}>공유할 내용 확인</button></>:<><p className="place-post-text">{memo||'사진으로 남기는 여행 이야기'}</p><p className="place-post-disclosure">사진 {drafts.length}장과 글, 이름이 다른 여행자에게 공개돼요.<br/>지도에는 <strong>{place.name}</strong> 위치로 표시돼요. 원본 사진의 촬영 위치 정보는 보내지 않아요.</p><button className="primary full" disabled={busy||!drafts.length} onClick={()=>void publish()}><Check size={17}/>{busy?'공유 중…':'사진 이야기 공개하기'}</button><button className="text-button full" disabled={busy} onClick={()=>setReview(false)}>돌아가서 수정</button></>}
    </div>}
    {message&&<p role="status" className="timeline-search-result">{message}</p>}{error&&<p role="alert" className="inline-error">{error}<button className="text-button" disabled={loading} onClick={()=>void load()}>다시 불러오기</button></p>}
    {loading&&!posts.length?<p role="status">{text.loading}</p>:!posts.length?<p className="place-community-empty">{text.empty}</p>:<div className="place-post-feed">{posts.map(p=><article key={p.id}><button type="button" className="place-post-photo" aria-haspopup="dialog" aria-label={`${galleryCopy[language].open} · ${p.title}`}
      onClick={event=>{event.currentTarget.focus({preventScroll:true});setPhotoId(p.id);}}>
      <img src={apiAssetUrl(p.photoUrl)} alt="" loading="lazy" decoding="async"/>
    </button><div><strong>{p.authorName}</strong><time>{new Date(p.createdAt).toLocaleDateString(language)}</time>{p.memo.trim()?<TranslatableComment caption body={p.memo.replace(/^\[(여행|맛집|사진)\]\s*/,'')} url={`/api/v2/places/${encodeURIComponent(place.id)}/photos/${encodeURIComponent(p.id)}`} owner={viewer.current} space={null} target={translationLanguage} language={language}/>:<p>{p.title}</p>}<button className="place-recommend" aria-label={`${p.authorName} · ${p.recommendedByMe?text.posted:text.recommend}`} aria-pressed={p.recommendedByMe} disabled={!!recommending||loading} onClick={()=>void recommend(p)}><ThumbsUp size={20}/>{recommending===p.id?'반영 중…':p.recommendedByMe?text.posted:text.recommend}<strong>{(p.recommendationCount||0).toLocaleString()}</strong></button><PhotoReport photoId={p.id} language={language} onReported={()=>{void load();onPublished()}}/></div></article>)}</div>}{more&&<button className="secondary full" disabled={loading||!!recommending} onClick={()=>void load(posts.length)}>사진 이야기 더 보기</button>}
    {photoIndex>=0&&<PlacePhotoViewer images={posts.map(post=>({url:post.photoUrl,title:post.title}))}
      index={photoIndex} heading={posts[photoIndex].authorName} className="place-community-gallery" language={language}
      onSelect={index=>setPhotoId(posts[index].id)} onClose={()=>setPhotoId(null)}/>}
  </section>;
}
