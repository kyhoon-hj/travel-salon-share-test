import {useEffect, useRef, useState} from 'react';
import {Camera, CloudSun, Flag, Images, Send, Share2, X} from 'lucide-react';
import type {MapNote, MarkerShareQuote} from './mapNotes';
import {MARKER_SHARE_POINTS} from './types';
import {apiFetch} from '../utils/api';
import {shareImage} from './shareSelection';
import {readNotePhoto} from './storage';
import {pickTossPhotos, takeTossPhoto, TossAlbumError} from './tossAlbum';
import type {RegisteredPlaceKind} from './registeredPlaces';
import {mapRegistrationCopy, registeredPlaceNames} from './mapRegistrationCopy';
import {photoComposerCopy} from './photoComposerCopy';
import {searchCopy, type TravelLanguage} from './travelPreferences';
import {courseNearbyCopy} from './coursePlaybackCopy';

type Props = {note: MapNote; editing?: boolean; owner: string; photoSpace: string|null; language: TravelLanguage; onSave: (note: MapNote, photo: Blob|null, share: boolean) => Promise<void>; onDelete: () => void; onClose: () => void; onSocialShare?: (photo:Blob|null)=>void; shareLabel?:string;onConditions:()=>void};

export default function MapNoteSheet({note, editing = false, owner, photoSpace, language, onSave, onDelete, onClose, onSocialShare, shareLabel,onConditions}: Props) {
  const labels = mapRegistrationCopy[language];
  const kinds = registeredPlaceNames[language];
  const photos = photoComposerCopy[language];
  const [title, setTitle] = useState(note.title);
  const [body, setBody] = useState(note.body);
  const [kind, setKind] = useState(note.registeredPlaceKind);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [photo, setPhoto] = useState<Blob|null>(null);
  const [preview, setPreview] = useState('');
  const [share, setShare] = useState(false);
  const [quote, setQuote] = useState<MarkerShareQuote|null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [albumFallback, setAlbumFallback] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!editing) {
      if (!note.hasPhoto) return;
      let current = true;
      void readNotePhoto(photoSpace,note.id).then(value=>{if(current && value)setPhoto(value);}).catch(()=>{if(current)setError(labels.photoError);});
      return () => {current=false;};
    }
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal,AbortSignal.timeout(8000)]);
    void apiFetch('/api/v2/marker-shares/quote',{headers:{'X-Traveler-Key':owner},signal},photoSpace).then(async response=> {
      const value = response.ok ? await response.json() as MarkerShareQuote : {enabled:false,points:MARKER_SHARE_POINTS} as const;
      if (!abort.signal.aborted) setQuote(value);
    }).catch(()=>{if(!abort.signal.aborted)setQuote({enabled:false,points:MARKER_SHARE_POINTS});});
    return ()=>abort.abort();
  }, [editing, note.hasPhoto, note.id, owner, photoSpace, labels.photoError]);
  useEffect(() => {
    if (!photo) {setPreview('');return;}
    const url=URL.createObjectURL(photo);
    setPreview(url);
    return ()=>URL.revokeObjectURL(url);
  }, [photo]);
  useEffect(() => {
    const back=()=>{if(!busy)onClose();};
    window.addEventListener('oneworld-map-note-back',back);
    return ()=>window.removeEventListener('oneworld-map-note-back',back);
  }, [busy,onClose]);

  async function attach(file:File) {
    try {
      if (file.size > 20 * 1024 * 1024) throw Error();
      setPhoto(await shareImage(file));
      setAlbumFallback(false);
    } catch {setError(photos.unreadable);}
  }
  async function choose(capture:boolean) {
    setError('');
    if (photoSpace===null) {(capture ? cameraInput : fileInput).current?.click();return;}
    setBusy(true);
    try {
      const file = capture ? await takeTossPhoto() : (await pickTossPhotos(1))[0];
      if (capture && file===undefined) cameraInput.current?.click();
      else if (file) await attach(file);
    } catch(e) {
      if (capture) setError(photos.cameraError);
      else {
        setError(e instanceof TossAlbumError && e.reason==='permission' ? photos.albumPermission : photos.albumError);
        setAlbumFallback(true);
      }
    }
    finally {setBusy(false);}
  }
  async function loadFile(input: HTMLInputElement) {
    const file=input.files?.[0];
    input.value='';
    if (!file) return;
    setBusy(true);setError('');
    try {await attach(file);}
    finally {setBusy(false);}
  }
  const points = quote?.points ?? MARKER_SHARE_POINTS;
  const price = points.toLocaleString(language);
  const enoughPoints = quote?.enabled && quote.balance>=points;
  async function save() {
    if (busy || !kind || !title.trim() || (share && !enoughPoints)) return;
    setError('');setBusy(true);
    try {await onSave({...note,registeredPlaceKind:kind,title:title.trim(),body:body.trim(),hasPhoto:!!photo},photo,share);}
    catch(e) {setError(e instanceof Error ? e.message : share ? labels.shareError : labels.saveError);}
    finally {setBusy(false);}
  }
  const heading = editing ? labels.register : note.title;
  return <div className="sheet-backdrop"><section className="sheet map-note-sheet" role="dialog" aria-modal="true" lang={language} aria-label={heading}>
    <header className="sheet-header"><h2>{heading}</h2><button type="button" className="icon-button" disabled={busy} aria-label={searchCopy[language].close} onClick={onClose}><X/></button></header>
    {editing ? <form onSubmit={event=>{event.preventDefault();void save();}}>
      <fieldset className="map-note-kinds" disabled={busy}><legend>{labels.type}</legend>
        {(Object.entries(kinds) as [RegisteredPlaceKind,string][]).map(([value,label])=><label key={value}>
          <input type="radio" name="place-kind" required checked={kind===value} onChange={()=>setKind(value)}/>{label}
        </label>)}
      </fieldset>
      <label>{labels.name}<input value={title} onChange={event => setTitle(event.target.value)} maxLength={64} required placeholder={labels.nameHint}/></label>
      <label>{labels.intro}<textarea value={body} onChange={event => setBody(event.target.value)} maxLength={1000} rows={3} placeholder={labels.introHint}/></label>
      <div className="map-note-photo-actions"><button type="button" className="secondary" disabled={busy} onClick={()=>void choose(true)}><Camera size={18}/>{photos.camera}</button><button type="button" className="secondary" disabled={busy} onClick={()=>void choose(false)}><Images size={18}/>{photos.album}</button></div>
      {albumFallback && <button type="button" className="secondary full" disabled={busy} onClick={()=>fileInput.current?.click()}>{photos.fromFile}</button>}
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={e=>void loadFile(e.currentTarget)}/>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={e=>void loadFile(e.currentTarget)}/>
      {preview && <figure className="map-note-photo"><img src={preview} alt={photos.photo}/><button className="text-button" type="button" disabled={busy} onClick={()=>setPhoto(null)}>{labels.removePhoto}</button></figure>}
      <fieldset className="map-note-visibility" disabled={busy} aria-describedby="map-note-visibility-info"><legend>{labels.visibility}</legend>
        <label><input type="radio" name="visibility" checked={!share} onChange={()=>setShare(false)}/>{labels.private}</label>
        <label><input type="radio" name="visibility" checked={share} onChange={()=>setShare(true)} disabled={!quote?.enabled}/>{labels.shared} · {price}P</label>
      </fieldset>
      <div id="map-note-visibility-info" className="map-note-visibility-info" aria-live="polite">
        <small>{share ? labels.publicInfo : labels.privateInfo}</small>
        {!quote ? <small>{labels.checking}</small> : !quote.enabled ? <small>{labels.offline}</small>
          : share && <small>{labels.balance(quote.balance.toLocaleString(language))}{!enoughPoints && ` · ${labels.low}`}</small>}
      </div>
      <button className="primary full" type="submit" disabled={busy || !kind || !title.trim() || (share && !enoughPoints)}>{share ? <Send size={18}/> : <Flag size={18}/>} {busy ? photos.saving : share ? labels.publish(price) : labels.save}</button>
    </form> : <>
      {note.registeredPlaceKind && <p className="detail-category">{kinds[note.registeredPlaceKind]}</p>}
      {preview && <figure className="map-note-photo"><img src={preview} alt={note.title}/></figure>}
      {note.body && <p className="map-note-body">{note.body}</p>}
      <button type="button" className="secondary full" aria-haspopup="dialog" onClick={onConditions}><CloudSun size={18}/>{courseNearbyCopy[language].open}</button>
      {onSocialShare && <button type="button" className="secondary full" onClick={()=>onSocialShare(photo)}><Share2 size={18}/>{shareLabel}</button>}
      {confirmDelete ? <div className="confirmation" role="alertdialog" aria-label={labels.deleteAsk}><p>{labels.deleteAsk}</p><button className="secondary" onClick={()=>setConfirmDelete(false)}>{labels.cancel}</button><button className="primary" onClick={onDelete}>{labels.remove}</button></div>
        : <button className="text-button" onClick={()=>setConfirmDelete(true)}>{labels.removeFromMap}</button>}
    </>}
    {error && <p className="inline-error" role="alert">{error}</p>}
  </section></div>;
}
