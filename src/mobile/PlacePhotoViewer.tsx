import {useLayoutEffect,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,X,ZoomIn,ZoomOut} from 'lucide-react';
import {apiAssetUrl} from '../utils/api';
import {searchCopy,type TravelLanguage} from './travelPreferences';
import './place-photo-viewer.css';

export const galleryCopy={
  ko:{open:'사진 크게 보기',previous:'이전 사진',next:'다음 사진'},
  en:{open:'Enlarge photo',previous:'Previous photo',next:'Next photo'},
  ja:{open:'写真を拡大',previous:'前の写真',next:'次の写真'},
  'zh-Hans':{open:'查看大图',previous:'上一张照片',next:'下一张照片'},
  'zh-Hant':{open:'查看大圖',previous:'上一張照片',next:'下一張照片'},
} satisfies Record<TravelLanguage,{open:string;previous:string;next:string}>;

const zoomCopy={
  ko:{zoom:'확대',fit:'전체 보기',area:'확대된 사진'},
  en:{zoom:'Zoom in',fit:'Fit photo',area:'Zoomed photo'},
  ja:{zoom:'拡大',fit:'全体表示',area:'拡大した写真'},
  'zh-Hans':{zoom:'放大',fit:'查看全图',area:'已放大的照片'},
  'zh-Hant':{zoom:'放大',fit:'查看全圖',area:'已放大的照片'},
} satisfies Record<TravelLanguage,{zoom:string;fit:string;area:string}>;

type ViewerImage={url:string;title:string};

export function PlacePhotoViewer({images,index,heading,className,language,onSelect,onClose}:{
  images:ViewerImage[];index:number;heading:string;className:string;language:TravelLanguage;onSelect:(index:number)=>void;onClose:()=>void;
}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const swipeStart=useRef<{id:number;x:number;y:number}|null>(null);
  const [zoomedUrl,setZoomedUrl]=useState<string|null>(null);
  const image=images[index];
  const labels=galleryCopy[language];
  const zoom=zoomCopy[language];
  const zoomed=zoomedUrl===image.url;
  const canSwipe=!zoomed&&images.length>1;
  const move=(offset:number)=>{
    const next=index+offset;
    if(images[next]){setZoomedUrl(null);onSelect(next);}
  };
  useLayoutEffect(()=>{
    const node=dialog.current;
    const trigger=document.activeElement;
    node?.showModal();
    return ()=>{
      node?.close();
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus({preventScroll:true});
    };
  },[]);
  return <dialog ref={dialog} className={`place-photo-viewer ${className}`} aria-label={heading} onClose={event=>{if(!event.currentTarget.open)onClose();}}
    onKeyDown={event=>{
      if(event.key==='Escape')event.stopPropagation();
      if((event.key==='ArrowLeft'||event.key==='ArrowRight')&&!(zoomed&&event.target instanceof HTMLElement&&event.target.classList.contains('place-photo-viewport'))){
        event.preventDefault();
        move(event.key==='ArrowLeft'?-1:1);
      }
    }}>
    <header><span>{heading}</span><div className="place-photo-actions">
      <button type="button" className="secondary place-photo-zoom" onClick={()=>setZoomedUrl(zoomed?null:image.url)}>
        {zoomed?<ZoomOut size={17} aria-hidden="true"/>:<ZoomIn size={17} aria-hidden="true"/>}{zoomed?zoom.fit:zoom.zoom}
      </button>
      <button type="button" className="icon-button" autoFocus aria-label={searchCopy[language].close} onClick={()=>dialog.current?.close()}><X size={22}/></button>
    </div></header>
    <div key={index} className="place-photo-viewport" data-zoomed={zoomed} data-swipe={canSwipe} tabIndex={zoomed?0:undefined}
      role={zoomed?'region':undefined} aria-label={zoomed?zoom.area:undefined}
      onTouchStart={event=>{
        const touch=canSwipe&&event.touches.length===1?event.touches[0]:null;
        swipeStart.current=touch?{id:touch.identifier,x:touch.clientX,y:touch.clientY}:null;
      }}
      onTouchCancel={()=>{swipeStart.current=null;}}
      onTouchEnd={event=>{
        const start=swipeStart.current;
        swipeStart.current=null;
        if(!canSwipe||!start)return;
        const end=Array.from(event.changedTouches).find(touch=>touch.identifier===start.id);
        if(!end)return;
        const dx=end.clientX-start.x;
        const dy=end.clientY-start.y;
        if(Math.abs(dx)>=48&&Math.abs(dx)>Math.abs(dy)*1.3)move(dx<0?1:-1);
      }}>
      <img src={apiAssetUrl(image.url)} alt={image.title} decoding="async" draggable={false}/>
    </div>
    {images.length>1&&<footer>
      <button type="button" className="icon-button" aria-label={labels.previous} aria-disabled={index===0} onClick={()=>move(-1)}><ChevronLeft size={22}/></button>
      <span role="status">{(index+1).toLocaleString(language)} / {images.length.toLocaleString(language)}</span>
      <button type="button" className="icon-button" aria-label={labels.next} aria-disabled={index===images.length-1} onClick={()=>move(1)}><ChevronRight size={22}/></button>
    </footer>}
  </dialog>;
}

