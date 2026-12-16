import {createWorker,OEM,PSM} from 'tesseract.js';
import type {BusinessItem} from './businessTypes';

// Match a named row and its final price. Phone numbers and descriptive lines without a price are ignored.
export function menuItemsFromText(text:string):BusinessItem[] {
  const pricePattern=/(?:\s|[·.]{2,})(?:(?:KRW|USD|JPY|₩|\$|¥)\s*)?(\d{1,3}(?:,\d{3})+|\d{1,8})(\.\d{1,2})?\s*(?:원|円|KRW|USD|JPY)?$/i;
  const items=new Map<string,BusinessItem>();
  for(const raw of text.normalize('NFKC').split(/\r?\n/u)){
    const line=raw.trim(),match=pricePattern.exec(line);
    if(!match)continue;
    const name=line.slice(0,match.index).replace(/(?:\s|[·.:_-])+$/u,'').trim();
    if(!name||name.length>60||!/\p{L}/u.test(name)||/^(?:합계|총액|소계|전화|연락처)(?:\s|$)|^(?:total|subtotal|tel|phone)\b/i.test(name))continue;
    const price=Number(match[1].replaceAll(',','')+(match[2]??''));
    if(!Number.isFinite(price)||price>100_000_000)continue;
    const key=name.toLowerCase().replace(/\s+/g,'');
    if(!items.has(key))items.set(key,{name,price});
  }
  return [...items.values()];
}

export async function readMenuPhotos(images:Blob[],onProgress:(fraction:number)=>void):Promise<BusinessItem[]> {
  const source=import.meta.env.DEV?new URL('/assets/menu-ocr/',location.href):new URL(/* @vite-ignore */ './menu-ocr/',import.meta.url);
  let index=0;
  const worker=await createWorker(['kor','eng'],OEM.LSTM_ONLY,{
    workerPath:new URL('worker.min.js',source).href,
    corePath:source.href,
    langPath:source.href.replace(/\/$/,''),
    workerBlobURL:false,
    logger:message=>{if(message.status==='recognizing text')onProgress((index+message.progress)/images.length);},
  });
  try{
    await worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_BLOCK});
    const text:string[]=[];
    for(const image of images){
      const {data}=await worker.recognize(image);
      text.push(data.text);
      index++;
    }
    return menuItemsFromText(text.join('\n'));
  }finally{await worker.terminate();}
}
