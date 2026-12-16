import {useEffect, useState} from 'react';
import {apiAssetUrl, apiFetch} from '../utils/api';
import {diaryCountry} from './travelDiary';
import {diaryLocale} from './diaryLocale';
import type {TravelLanguage} from './travelPreferences';

const countryCodes='KR JP TW US FR IT GB DE ES PT CH AT CZ NL BE DK SE NO FI IS AU NZ SG HK MO CN TH VN PH MY ID KH LA IN NP LK MN CA MX BR AR PE CL TR GR HR HU PL RO IE AE SA QA JO EG MA ZA KE TZ IL FJ GE KZ UZ DO CU CR CO EC BO ZA TM AM BH BD'.split(' ');
const displays = new Map<TravelLanguage,{code:string;name:string}[]>();
export function DiaryCountryOptions({language='ko'}:{language?:TravelLanguage}) {
  if(!displays.has(language))displays.set(language,[...new Set(countryCodes)].map(code=>({code,name:diaryCountry(code,language)})).sort((a,b)=>a.name.localeCompare(b.name,language)));
  return <>{displays.get(language)!.map(({code,name})=><option key={code} value={code}>{name}</option>)}<option value="ZZ">{diaryLocale[language].many}</option></>;
}

export function DiaryImage({image, secured, owner, alt}: {image:string; secured:boolean; owner:string; alt:string}) {
  const [blob,setBlob]=useState<{path:string;url:string}|null>(null);
  useEffect(()=>{
    if (!secured) return;
    const controller=new AbortController();let url='';
    void apiFetch(image,{headers:{'X-Traveler-Key':owner},signal:controller.signal}).then(async response=>{
      if (!response.ok) return;
      const file=await response.blob();
      if (!controller.signal.aborted) {url=URL.createObjectURL(file);setBlob({path:image,url});}
    }).catch(()=>{});
    return ()=>{controller.abort();if(url)URL.revokeObjectURL(url);};
  },[image,secured,owner]);
  const source=secured?(blob?.path===image?blob.url:undefined):apiAssetUrl(image);
  return source?<img src={source} alt={alt} loading="lazy"/>:null;
}
