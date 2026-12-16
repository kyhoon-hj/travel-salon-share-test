import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import type {EventArea} from '../src/mobile/types.ts';

type BoundsEntry=[west:number,south:number,east:number,north:number,offset:number];
type AreaEntry=[city:string,neighborhood:string,neighborhoodCode:string,parts:BoundsEntry[]];
let snapshot:{areas:AreaEntry[];geometry:Buffer}|undefined;

function loadSnapshot() {
  if(snapshot)return snapshot;
  const file=gunzipSync(readFileSync(new URL('./data/event-boundaries-20261001.bin.gz',import.meta.url)));
  const geometryOffset=4+file.readUInt32LE(0);
  const areas=JSON.parse(file.toString('utf8',4,geometryOffset)) as AreaEntry[];
  snapshot={areas,geometry:file.subarray(geometryOffset)};
  return snapshot;
}

function contains(geometry:Buffer,offset:number,x:number,y:number) {
  const count=geometry.readUInt32LE(offset);
  let next=offset+4;
  for(let ring=0; ring<count; ring++) {
    const points=geometry.readUInt32LE(next);
    const start=next+4;
    next=start+8*points;
    let previousX=geometry.readInt32LE(next-8),previousY=geometry.readInt32LE(next-4);
    let inside=false;
    for(let i=start;i<next;i+=8) {
      const pointX=geometry.readInt32LE(i),pointY=geometry.readInt32LE(i+4);
      if((pointY>y)!==(previousY>y)&&x<(previousX-pointX)*(y-pointY)/(previousY-pointY)+pointX)inside=!inside;
      previousX=pointX;
      previousY=pointY;
    }
    if(ring===0?!inside:inside)return false;
  }
  return true;
}

export function findEventArea(lat:number,lng:number):EventArea|undefined {
  if(lat<32||lat>39||lng<124||lng>132)return undefined;
  const x=Math.round(lng*1000000),y=Math.round(lat*1000000);
  const {areas,geometry}=loadSnapshot();
  for(const [city,neighborhood,neighborhoodCode,parts] of areas) {
    for(const [west,south,east,north,offset] of parts) {
      if(x>=west&&x<=east&&y>=south&&y<=north&&contains(geometry,offset,x,y))return {city,neighborhood,neighborhoodCode};
    }
  }
  return undefined;
}
