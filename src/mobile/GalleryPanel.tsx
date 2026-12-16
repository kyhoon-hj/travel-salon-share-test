import type { useDeviceGallery } from './useDeviceGallery';
import type {TravelLanguage} from './travelPreferences';
import {galleryText} from './galleryCopy';

export default function GalleryPanel({gallery,onPick,onBrowse,registered,located,language}:{
  gallery:ReturnType<typeof useDeviceGallery>;onPick:()=>void;onBrowse:()=>void;registered:number;located:number;language:TravelLanguage;
}) {
  const s=gallery.status,busy=s.state==='scanning'||gallery.reading;
  const text=galleryText(language);
  const noLocation=Math.max(0,s.processed-s.located-s.unreadable);
  return <section className="gallery-connect" lang={language} aria-label={text.heading}>
    <div><strong>{text.heading}</strong><p>{gallery.available?text.automatic:text.limitedPicker}</p></div>
    {gallery.available ? <>
      <div className="gallery-actions">
        <button type="button" className="primary" disabled={busy} onClick={onBrowse}>{busy?text.scanning:text.browse}</button>
        {s.state==='scanning'&&<button type="button" className="secondary" onClick={gallery.cancel}>{text.stop}</button>}
        {s.state!=='idle'&&!busy&&<button type="button" className="text-button" onClick={gallery.disconnect}>{text.disconnect}</button>}
      </div>
      {s.state!=='idle'&&<div className="gallery-status">
        <p role="status">{busy?`${text.number(s.processed)} / ${text.number(s.total)}`:`${text.available} ${text.photos(gallery.photos.length)} · ${text.selected} ${text.photos(registered)} · ${text.located} ${text.photos(located)}`}</p>
        {busy&&<progress value={s.processed} max={Math.max(1,s.total)} aria-label={text.scanning}/>}
        {!busy&&noLocation>0&&<p>{text.noLocation} · {text.photos(noLocation)}</p>}
        {!busy&&s.unreadable>0&&<p>{text.unreadable} · {text.photos(s.unreadable)}</p>}
        {!busy&&!s.fullAccess&&<p>{s.state==='permission'?text.permission:text.restricted}</p>}
        {!busy&&!s.locationAccess&&s.state!=='permission'&&<p>{text.locationPermission}</p>}
        {!busy&&(!s.fullAccess||!s.locationAccess)&&<button type="button" className="secondary" onClick={gallery.settings}>{text.settings}</button>}
        {s.state==='error'&&<p role="alert">{text.error}</p>}
        {s.state==='cancelled'&&<p>{text.cancelled}</p>}
      </div>}
      <small>{text.privacy}</small>
    </> : <button type="button" className="secondary" onClick={onPick}>{text.choose}</button>}
  </section>;
}
