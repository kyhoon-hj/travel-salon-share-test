import {useEffect, useRef, useState,type ReactNode} from 'react';
import {Languages} from 'lucide-react';
import {apiFetch} from '../utils/api';
import {CONTENT_LANGUAGES, type ContentLanguage, type DiaryCommentTranslation, type FieldTranslation} from './contentTranslation';
import {diaryLocale} from './diaryLocale';
import type {TravelLanguage} from './travelPreferences';
import type {PlaceBusiness} from './businessTypes';
import {BusinessDetailsPanel} from './BusinessDetailsPanel';

type Result = Pick<FieldTranslation,'changed'|'models'>;
type TranslationArgs = {url:string; owner:string; space:string|null; target:ContentLanguage; source?:ContentLanguage; comment?:string; publicView?:boolean};

export function useDiaryTranslation<T extends Result>({url,owner,space,target,source,comment,publicView}:TranslationArgs) {
  const request=useRef<AbortController|null>(null);
  const params=new URLSearchParams({target,...(source?{source}:{}),...(comment?{comment}:{}),...(publicView?{view:'public'}:{})});
  const path=`${url}/translation?${params}`;
  const [state,setState]=useState<{path:string;status:'working'|'error'|'ready';result?:T;show?:boolean}|null>(null);
  const current=state?.path===path?state:null;
  useEffect(()=>()=>request.current?.abort(),[path,owner,space]);
  async function toggle() {
    if (current?.status==='ready'&&current.result?.changed) {
      setState({...current,show:!current.show});return;
    }
    request.current?.abort();
    const abort=new AbortController();request.current=abort;
    setState({path,status:'working'});
    try {
      const response=await apiFetch(path,{headers:{'X-Traveler-Key':owner},signal:AbortSignal.any([abort.signal,AbortSignal.timeout(43000)])},space);
      if (!response.ok) throw Error();
      const result:T=await response.json();
      if (!abort.signal.aborted) setState({path,status:'ready',result,show:result.changed});
    } catch {if (!abort.signal.aborted) setState({path,status:'error'});}
  }
  return {toggle,status:current?.status,unchanged:current?.status==='ready'&&!current.result?.changed,result:current?.show?current.result:undefined};
}

export function TranslationControl({language,busy,active,error,unchanged,comment=false,onClick}: {
  language:TravelLanguage;busy:boolean;active:boolean;error:boolean;unchanged:boolean;comment?:boolean;onClick:()=>void;
}) {
  const copy=diaryLocale[language];
  return <div className="diary-translation-control">
    <button className="text-button" type="button" onClick={onClick} disabled={busy} aria-pressed={active} aria-busy={busy}>
      <Languages size={17}/>{busy?copy.working:active?copy.original:comment?copy.translateComment:copy.translate}
    </button>
    {(error||unchanged)&&<small role="status">{error?copy.unavailable:copy.unchanged}</small>}
  </div>;
}

export function TranslationCredit({language,models}:{language:TravelLanguage;models:Result['models']}) {
  const copy=diaryLocale[language];
  return <small className="diary-translation-credit">{copy.machine}
    {models.includes('argos')&&<> · <a href="https://github.com/argosopentech/argos-translate" target="_blank" rel="noreferrer">Argos Translate</a></>}
    {models.includes('opus')&&<> · <a href="https://github.com/Helsinki-NLP/Opus-MT" target="_blank" rel="noreferrer">OPUS-MT</a> (<a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>)</>}
    {!models.length&&<> · <a href="https://github.com/BYVoid/OpenCC" target="_blank" rel="noreferrer">OpenCC</a></>}
  </small>;
}

export function DiaryLanguageOptions({languages}:{languages:ContentLanguage[]}) {
  return <>{languages.map(language=><option key={language} value={language}>{CONTENT_LANGUAGES[language]}</option>)}</>;
}

export function TranslatableComment({body,language,caption=false,...args}:TranslationArgs&{body:string;language:TravelLanguage;caption?:boolean}) {
  const translated=useDiaryTranslation<DiaryCommentTranslation>(args);
  return <>
    <p lang={translated.result?args.target:undefined}>{translated.result?.body??body}</p>
    <TranslationControl language={language} busy={translated.status==='working'} active={!!translated.result} error={translated.status==='error'} unchanged={translated.unchanged} comment={!caption} onClick={()=>void translated.toggle()}/>
    {translated.result&&<TranslationCredit language={language} models={translated.result.models}/>}
  </>;
}

export function TranslatablePlaceText({id,title,description,story,tip,owner,target,language,date,children,business}: {
  id:string;title:string;description:string;story?:string;tip?:string;owner:string;target:ContentLanguage;language:TravelLanguage;date?:string;children?:ReactNode;business?:PlaceBusiness;
}) {
  const translated=useDiaryTranslation<FieldTranslation>({url:`/api/v2/tourism/places/${encodeURIComponent(id)}`,owner,space:null,target});
  const fields=translated.result?.fields;
  const headings={ko:['이곳에 담긴 이야기','촬영 팁'],en:['About this place','Photo tips'],ja:['この場所の物語','撮影のヒント'],
    'zh-Hans':['地点故事','拍摄建议'],'zh-Hant':['地點故事','拍攝建議']}[language];
  return <div className="place-language-content" lang={fields?target:undefined}>
    <h2>{fields?.[0]||title}</h2>
    {children}
    {(fields?.[1]||description)&&<p>{fields?.[1]||description}</p>}
    {business&&<BusinessDetailsPanel business={business} language={language} verified translation={fields?.slice(4)}/>}
    {tip&&<section><h3>{headings[1]}</h3><p>{fields?.[3]||tip}</p></section>}
    {story&&story!==description&&<section><h3>{headings[0]}</h3><p>{fields?.[2]||story}</p></section>}
    {date&&<small>{date}</small>}
    <TranslationControl language={language} busy={translated.status==='working'} active={!!fields} error={translated.status==='error'} unchanged={translated.unchanged} onClick={()=>void translated.toggle()}/>
    {translated.result&&<TranslationCredit language={language} models={translated.result.models}/>}
  </div>;
}
