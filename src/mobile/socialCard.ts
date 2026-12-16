import {validCoord} from './types';

export type RegionCover = {url:string;sourceUrl:string;credit:string};
export type SocialPlace = {title:string; lat:number; lng:number; locationQuery?:string; privateRecord?:boolean; cover?:RegionCover; loadPhoto?:()=>Promise<Blob>};
export type PlaceAction = {label:string; url:string};

export function placeLinks({lat,lng,locationQuery}:Pick<SocialPlace,'lat'|'lng'|'locationQuery'>){
  if(!validCoord(lat,lng)) throw new Error('Invalid map position');
  const point=locationQuery || `${lat.toFixed(6)},${lng.toFixed(6)}`;
  return {
    map:`https://www.google.com/maps/search/?${new URLSearchParams({api:'1',query:point})}`,
    directions:`https://www.google.com/maps/dir/?${new URLSearchParams({api:'1',destination:point})}`,
  };
}

function textLines(context:CanvasRenderingContext2D,text:string,width:number,maxLines:number){
  const lines=[''];
  for(const character of Array.from(text.trim().replace(/\s+/g,' '))){
    const i=lines.length-1;
    if(context.measureText(lines[i]+character).width<=width){lines[i]+=character;continue;}
    if(lines.length===maxLines){
      while(context.measureText(lines[i]+'…').width>width) lines[i]=lines[i].slice(0,-1);
      lines[i]+='…';break;
    }
    lines.push(character.trimStart());
  }
  return lines;
}

export async function mapPostcard(place:SocialPlace,brand:string,actions:readonly PlaceAction[],photo?:Blob,photoCredit?:string){
  const canvas=document.createElement('canvas');
  canvas.width=1080;canvas.height=1080;
  const ctx=canvas.getContext('2d');
  if(!ctx) throw new Error('Canvas unavailable');
  ctx.fillStyle='#fff9ee';ctx.fillRect(0,0,1080,1080);
  ctx.save();
  ctx.beginPath();ctx.roundRect(58,58,964,480,36);ctx.clip();
  if(photo){
    const picture=await createImageBitmap(photo);
    try {
      ctx.fillStyle='#f2eddf';ctx.fillRect(58,58,964,480);
      const scale=Math.min(964/picture.width,480/picture.height);
      const width=picture.width*scale,height=picture.height*scale;
      ctx.drawImage(picture,540-width/2,298-height/2,width,height);
    } finally {picture.close();}
  }else{
    ctx.fillStyle='#dce9c9';ctx.fillRect(58,58,964,480);
    ctx.lineCap='round';ctx.lineJoin='round';
    ctx.strokeStyle='#a2ccd1';ctx.lineWidth=72;
    ctx.beginPath();ctx.moveTo(872,80);ctx.bezierCurveTo(917,288,626,302,679,446);ctx.bezierCurveTo(719,542,935,505,1004,680);ctx.stroke();
    ctx.strokeStyle='#fff8e6';ctx.lineWidth=18;
    const paths=[[[102,195],[460,114],[745,200],[1018,145]],[[50,452],[265,279],[541,315],[687,225]],[[230,56],[302,207],[290,369],[463,648]],[[58,600],[369,526],[537,542],[788,680]],[[473,96],[530,235],[541,315],[590,780]]];
    for(const path of paths){ctx.beginPath();path.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.stroke();}
    ctx.fillStyle='#234d43';ctx.beginPath();ctx.ellipse(534,482,95,19,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#bf562d';ctx.strokeStyle='#fff9ee';ctx.lineWidth=10;
    ctx.beginPath();ctx.moveTo(540,478);ctx.bezierCurveTo(466,400,421,346,421,293);ctx.arc(540,293,119,Math.PI,0);ctx.bezierCurveTo(659,346,615,400,540,478);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.fillStyle='#fff9ee';ctx.beginPath();ctx.arc(540,292,38,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
  ctx.textBaseline='top';
  if(photoCredit){ctx.fillStyle='#526c5b';ctx.font='500 20px system-ui, sans-serif';ctx.fillText(photoCredit,72,549);}
  ctx.fillStyle='#3d6a58';ctx.font='700 28px system-ui, sans-serif';ctx.fillText(brand,72,581);
  ctx.fillStyle='#203e34';ctx.font='700 60px system-ui, sans-serif';
  textLines(ctx,place.title,932,2).forEach((line,i)=>ctx.fillText(line,72,624+i*62));

  const {encode}=await import('uqr');
  for(const [index,action] of actions.entries()){
    const panelX=58+index*494;
    ctx.fillStyle='#edf2e7';ctx.beginPath();ctx.roundRect(panelX,760,470,264,28);ctx.fill();
    const qr=encode(action.url,{ecc:'M',border:4});
    const unit=Math.floor(190/qr.data.length);
    const size=unit*qr.data.length;
    const x=panelX+Math.round((470-size)/2),y=776+Math.round((190-size)/2);
    ctx.fillStyle='#fff';ctx.fillRect(x,y,size,size);
    ctx.fillStyle='#18291f';
    qr.data.forEach((row,j)=>row.forEach((dark,i)=>{if(dark)ctx.fillRect(x+i*unit,y+j*unit,unit,unit);}));
    ctx.font='700 35px system-ui, sans-serif';ctx.textAlign='center';ctx.fillText(action.label,panelX+235,977);
  }
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error('Image unavailable')),'image/png'));
  return new File([blob],'travel-salon-place.png',{type:'image/png'});
}
