import {useEffect,useMemo,useState} from 'react';
import {Copy,Download,MapPin,Share2,X} from 'lucide-react';
import {copy,type TravelLanguage} from './travelPreferences';
import {socialCopy} from './socialShareCopy';
import {mapPostcard,placeLinks,type SocialPlace} from './socialCard';

export default function SocialShareSheet({place,language,toss,onClose,onLocate}:{place:SocialPlace;language:TravelLanguage;toss:boolean;onClose:()=>void;onLocate:()=>void}){
  const labels=socialCopy[language];
  const brand=copy[language].brand;
  const actions=useMemo(()=>{
    const links=placeLinks(place);
    return [{label:labels.map,url:links.map},{label:labels.directions,url:links.directions}];
  },[place,labels.map,labels.directions]);
  const shareText=[place.title,...actions.map(action=>`${action.label}\n${action.url}`)].join('\n\n');
  const [includePhoto,setIncludePhoto]=useState(false);
  const [card,setCard]=useState<{file:File;preview:string}|null>(null);
  const [message,setMessage]=useState('');
  const [imageError,setImageError]=useState('');
  const [busy,setBusy]=useState(false);
  const [showLink,setShowLink]=useState(false);

  useEffect(()=>{
    let closed=false,preview='';
    async function prepare(){
      try {
        let photo=includePhoto ? await place.loadPhoto?.() : undefined;
        if(place.cover){
          const response=await fetch(place.cover.url,{signal:AbortSignal.timeout(5000)}).catch(()=>null);
          if(response?.ok) photo=await response.blob();
        }
        const file=await mapPostcard(place,brand,actions,photo,photo?place.cover?.credit:undefined);
        if(closed) return;
        preview=URL.createObjectURL(file);
        setCard({file,preview});
      } catch {if(!closed)setImageError(includePhoto ? labels.photoError : labels.shareError);}
    }
    void prepare();
    return ()=>{closed=true;if(preview)URL.revokeObjectURL(preview);};
  },[actions,brand,includePhoto,labels.photoError,labels.shareError,place]);

  async function send(){
    setMessage('');setBusy(true);
    try{
      if(typeof navigator.share==='function'){
        const data:ShareData={title:place.title,text:shareText};
        await navigator.share(card&&navigator.canShare?.({files:[card.file]}) ? {...data,files:[card.file]} : data);
      }else if(toss){
        const {Share}=await import('@apps-in-toss/web-framework');
        await Share.sendMessage({message:shareText});
      }
    }catch(error){if(!(error instanceof DOMException&&error.name==='AbortError'))setMessage(labels.shareError);}
    finally{setBusy(false);}
  }

  async function copyLink(){
    try{await navigator.clipboard.writeText(shareText);setMessage(labels.copied);}
    catch{setShowLink(true);setMessage('');}
  }

  return <div className="sheet-backdrop social-share-backdrop"><section className="sheet social-share-sheet" role="dialog" aria-modal="true" aria-label={labels.title} lang={language}>
    <header className="sheet-header"><h2>{labels.title}</h2><button type="button" className="icon-button" aria-label={labels.close} onClick={onClose} autoFocus><X/></button></header>
    {card ? <img className="social-share-preview" src={card.preview} alt={place.title}/> : <div className="social-share-placeholder"><MapPin size={28}/><strong>{place.title}</strong>{!imageError&&<span role="status">{labels.preparing}</span>}</div>}
    <button type="button" className="secondary full" onClick={onLocate}><MapPin size={18}/>{labels.map}</button>
    {place.loadPhoto && <label className="social-share-include"><input type="checkbox" checked={includePhoto} disabled={busy} onChange={e=>{setCard(null);setImageError('');setMessage('');setIncludePhoto(e.target.checked);}}/>{labels.includePhoto}</label>}
    {place.privateRecord&&<p className="social-share-note">{labels.privacy}</p>}
    {(typeof navigator.share==='function'||toss)&&<><button type="button" className="primary full" disabled={busy||(!card&&!imageError)} onClick={()=>void send()}><Share2 size={18}/>{labels.device}</button><small>{labels.hint}</small></>}
    <div className="social-share-actions">
      {card && <a className="secondary" href={card.preview} download={card.file.name}><Download size={18}/>{labels.save}</a>}
      <button type="button" className="secondary" onClick={()=>void copyLink()}><Copy size={17}/>{labels.copy}</button>
    </div>
    {showLink&&<textarea className="social-link-field" readOnly aria-label={labels.copy} value={shareText} rows={4} onFocus={e=>e.target.select()}/>}
    {(message||imageError)&&<p className="social-share-note" role="status">{message||imageError}</p>}
  </section></div>;
}
