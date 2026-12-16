import land from './data/land-110m.json' with { type: 'json' };
import type { TimelineLeg } from './timeline';
import { legPosition } from './timeline';
type Point=number[];
export type SeaRange=[start:number,end:number];
// Natural Earth 1:110m land, public domain. Animation only: not transport inference.
const polygons=land.map(p=>({rings:p.coordinates,bounds:p.coordinates[0].reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[180,90,-180,-90])}));
function inRing(x:number,y:number,ring:Point[]) {
  let inside=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++) {
    const [ax,ay]=ring[i],[bx,by]=ring[j];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)inside=!inside;
  }
  return inside;
}
export function onLand(lng:number,lat:number) {
  const x=((lng+180)%360+360)%360-180;
  return polygons.some(p=>x>=p.bounds[0]&&x<=p.bounds[2]&&lat>=p.bounds[1]&&lat<=p.bounds[3]&&inRing(x,lat,p.rings[0])&&!p.rings.slice(1).some(r=>inRing(x,lat,r)));
}
export function seaRanges(leg:TimelineLeg):SeaRange[] {
  // Short bridges/river crossings and coarse coastline noise keep the car.
  if(leg.km<35)return [];
  const steps=Math.min(160,Math.max(8,Math.ceil(leg.km/8))),ranges:SeaRange[]=[];
  let start=-1;
  for(let i=0;i<=steps;i++) {
    const water=i<steps&&!onLand(...legPosition(leg,(i+.5)/steps));
    if(water&&start<0)start=i;
    if(!water&&start>=0){if((i-start)*leg.km/steps>=24)ranges.push([start/steps,i/steps]);start=-1;}
  }
  return ranges;
}
export const transportAt=(ranges:SeaRange[],progress:number):'car'|'plane'=>ranges.some(([a,b])=>progress>=a&&progress<b)?'plane':'car';
