import {useState} from 'react';
import {CalendarDays,Clock3,Languages,MapPin,Phone} from 'lucide-react';
import {apiAssetUrl} from '../utils/api';
import {BUSINESS_LANGUAGES,businessItemLabel,type BusinessMediaKind,type BusinessMediaPhoto,type PublicBusiness} from './businessTypes';
import type {TravelLanguage} from './travelPreferences';
import {galleryCopy,PlacePhotoViewer} from './PlacePhotoViewer';

const copy = {
  ko:{title:'방문 안내',verified:'운영자 확인',hours:'운영시간',checkIn:'입실',checkOut:'퇴실',event:'행사 기간',notes:'이용 안내',policy:'예약·취소 안내',capacity:(n:number)=>`최대 ${n}명`,prices:'안내 가격',call:'전화 문의',website:'공식 홈페이지',items:['대표 메뉴','대표 메뉴','대표 상품','객실','체험 프로그램','행사 회차']},
  en:{title:'Visitor information',verified:'Verified operator',hours:'Opening hours',checkIn:'Check-in',checkOut:'Check-out',event:'Event dates',notes:'Visitor notes',policy:'Booking and cancellation',capacity:(n:number)=>`Up to ${n} guests`,prices:'Listed prices',call:'Call the venue',website:'Official website',items:['Menu','Menu','Products','Rooms','Activities','Event sessions']},
  ja:{title:'訪問案内',verified:'運営者確認済み',hours:'営業時間',checkIn:'チェックイン',checkOut:'チェックアウト',event:'開催期間',notes:'利用案内',policy:'予約・キャンセル案内',capacity:(n:number)=>`最大${n}名`,prices:'参考料金',call:'電話で問い合わせ',website:'公式サイト',items:['メニュー','メニュー','商品','客室','体験プログラム','開催回']},
  'zh-Hans':{title:'到访信息',verified:'经营者已核实',hours:'营业时间',checkIn:'入住',checkOut:'退房',event:'活动时间',notes:'到访须知',policy:'预订与取消',capacity:(n:number)=>`最多 ${n} 人`,prices:'参考价格',call:'电话咨询',website:'官方网站',items:['菜单','菜单','商品','客房','体验项目','活动场次']},
  'zh-Hant':{title:'到訪資訊',verified:'營運者已驗證',hours:'營業時間',checkIn:'入住',checkOut:'退房',event:'活動時間',notes:'到訪須知',policy:'預訂與取消',capacity:(n:number)=>`最多 ${n} 人`,prices:'參考價格',call:'電話洽詢',website:'官方網站',items:['菜單','菜單','商品','客房','體驗項目','活動場次']},
} as const;
const kindIndex={'음식점':0,'카페':1,'상점':2,'숙소':3,'체험':4,'행사':5} as const;
type Overview=Pick<PublicBusiness,'kind'|'address'|'phone'|'hours'|'website'|'naverPlaceUrl'|'features'|'details'>&{media?:BusinessMediaPhoto[]};
const mediaCopy={
  ko:{gallery:'매장 사진',menu:'메뉴판 사진',naver:'네이버 플레이스'},
  en:{gallery:'Venue photos',menu:'Menu photos',naver:'Naver Place'},
  ja:{gallery:'店舗写真',menu:'メニュー写真',naver:'NAVERプレイス'},
  'zh-Hans':{gallery:'店铺照片',menu:'菜单照片',naver:'NAVER 地点'},
  'zh-Hant':{gallery:'店舖照片',menu:'菜單照片',naver:'NAVER 地點'},
} satisfies Record<TravelLanguage,Record<BusinessMediaKind|'naver',string>>;

export function BusinessDetailsPanel({business,language='ko',verified=false,links=true,translation}: {business:Overview;language?:TravelLanguage;verified?:boolean;links?:boolean;translation?:string[]}) {
  const labels=copy[language],details=business.details;
  const mediaLabels=mediaCopy[language];
  const [selectedPhoto,setSelectedPhoto]=useState<{kind:BusinessMediaKind;index:number}|null>(null);
  const heading=language==='ko'?businessItemLabel[business.kind]:labels.items[kindIndex[business.kind]];
  const phone=business.phone.replace(/[^+\d]/g,'');
  const date=(value:string)=>new Intl.DateTimeFormat(language,{dateStyle:'medium',timeStyle:'short',timeZone:'UTC'}).format(new Date(value+'Z'));
  return <section className="business-public-info" aria-label={labels.title}>
    <div className="business-public-heading"><h3>{labels.title}</h3>{verified&&<span className="business-status">{labels.verified}</span>}</div>
    {business.address&&<p><MapPin size={15}/>{business.address}</p>}
    {!!business.features?.length&&<div className="business-tags">{business.features.map(tag=><span key={tag}>{tag}</span>)}</div>}
    {business.hours&&<p><Clock3 size={15}/><span>{labels.hours} · {business.hours}</span></p>}
    {details?.eventStart&&details.eventEnd&&<p><CalendarDays size={15}/><span>{labels.event}<br/>{date(details.eventStart)} – {date(details.eventEnd)}<small>{details.timezone}</small></span></p>}
    {(details?.checkIn||details?.checkOut)&&<p><Clock3 size={15}/><span>{[details.checkIn&&`${labels.checkIn} ${details.checkIn}`,details.checkOut&&`${labels.checkOut} ${details.checkOut}`].filter(Boolean).join(' · ')}<small>{details.timezone}</small></span></p>}
    {!!details?.languages.length&&<p><Languages size={15}/>{details.languages.map(code=>BUSINESS_LANGUAGES[code]).join(' · ')}</p>}
    {(['gallery','menu'] as const).map(kind=>{
      const images=(business.media??[]).filter(item=>item.kind===kind)
        .map((item,index)=>({url:item.url,title:`${mediaLabels[kind]} ${(index+1).toLocaleString(language)}`}));
      return images.length>0&&<section className="business-public-media" key={kind}><h4>{mediaLabels[kind]}</h4>
        <ul className="business-media-grid">{images.map((item,index)=><li key={index}><button type="button" aria-haspopup="dialog" aria-label={`${item.title} · ${galleryCopy[language].open}`}
          onClick={event=>{event.currentTarget.focus({preventScroll:true});setSelectedPhoto({kind,index});}}>
          <img src={apiAssetUrl(item.url)} alt="" loading="lazy" decoding="async"/></button></li>)}</ul>
        {selectedPhoto?.kind===kind&&images[selectedPhoto.index]&&<PlacePhotoViewer className="business-media-dialog" images={images}
          index={selectedPhoto.index} heading={mediaLabels[kind]} language={language} onSelect={index=>setSelectedPhoto({kind,index})} onClose={()=>setSelectedPhoto(null)}/>}
      </section>;
    })}
    {!!details?.items.length&&<section className="business-public-items"><div className="business-public-heading"><h4>{heading}</h4>{details.items.some(item=>item.price!==undefined)&&<small>{labels.prices}</small>}</div>
      <ul>{details.items.map((item,index)=><li key={index}><div><strong>{translation?.[2+2*index]||item.name}</strong>{item.price!==undefined&&<span>{new Intl.NumberFormat(language,{style:'currency',currency:details.currency}).format(item.price)}</span>}</div>
        {(item.time||item.capacity)&&<small>{[item.time,item.capacity&&labels.capacity(item.capacity)].filter(Boolean).join(' · ')}</small>}{item.note&&<p>{translation?.[3+2*index]||item.note}</p>}</li>)}</ul>
    </section>}
    {details?.visitNotes&&<section><h4>{labels.notes}</h4><p>{translation?.[0]||details.visitNotes}</p></section>}
    {details?.bookingPolicy&&<section><h4>{labels.policy}</h4><p>{translation?.[1]||details.bookingPolicy}</p></section>}
    {(phone||business.website||business.naverPlaceUrl)&&<div className="business-contact">
      {phone&&(links?<a href={`tel:${phone}`}><Phone size={16}/>{labels.call}</a>:<span>{business.phone}</span>)}
      {business.website&&(links?<a href={business.website} target="_blank" rel="noreferrer">{labels.website}</a>:<span>{business.website}</span>)}
      {business.naverPlaceUrl&&(links?<a href={business.naverPlaceUrl} target="_blank" rel="noreferrer">{mediaLabels.naver}</a>:<span>{mediaLabels.naver} · {business.naverPlaceUrl}</span>)}
    </div>}
  </section>;
}
