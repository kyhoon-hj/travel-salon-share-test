import {mapMarkerKind,placeOrigin, type MapMarkerKind,type PlaceOrigin} from './g1MapStyle';
import type {StoryPlace} from './travelPlaces';
import {markerPalette} from './mapMarkerPalette';

const emblems: Record<MapMarkerKind, string> = {
  museum: '<path d="M24 41 48 27l24 14z" fill="#fff0ce"/><path d="M27 45h42M25 66h46M34 46v16m14-16v16m14-16v16" />',
  pavilion: '<path d="m22 43 26-16 26 16-9 4H31z" fill="#fff0ce"/><path d="M31 48v17m34-17v17M27 67h42M34 60l12-9 15 9"/>',
  place: '<path d="M48 28c2 12 8 18 20 20-12 2-18 8-20 20-2-12-8-18-20-20 12-2 18-8 20-20Z" fill="#fff0ce"/>',
  shop: '<path d="M28 45h40l-4-13H32z" fill="#fff0ce"/><path d="M31 49v17h34V49M40 33l-2 11m16-11 2 11M50 65V54h8v11"/>',
  event: '<path d="M29 48h38v19H29zM25 41h46v8H25zM48 40v26"/><path d="M48 40c-22-1-17-22-4-10l4 10c20-1 19-22 5-11z"/>',
  airport:'<path d="M48 64V29m-1 11L29 54m20-14 18 14m-19 3-8 7m8-7 8 7"/>',
  terminal:'<rect x="29" y="30" width="38" height="31" rx="6"/><path d="M30 46h36M35 62v5m26-5v5m-22-14h1m16 0h1"/>',
  rail:'<rect x="33" y="28" width="30" height="29" rx="6"/><path d="M34 42h28M41 58l-8 9m22-9 8 9M42 50h1m10 0h1"/>',
  metro:'<path d="M26 64V46a22 22 0 0 1 44 0v18M39 61V43l9 12 9-12v18"/>',
  cityHall:'<path d="M48 40V25h13l-4 5 4 5H49M27 65h42M31 63V41h34v22m-25-14h1m14 0h1M45 63V53h6v10"/>',
  diplomatic:'<circle cx="48" cy="46" r="20"/><ellipse cx="48" cy="46" rx="8" ry="20"/><path d="M28 46h40"/>',
  residentCenter:'<path d="M26 46l22-16 22 16M33 44v21h30V44"/><circle cx="48" cy="47" r="4"/><path d="M40 62a8 8 0 0 1 16 0"/>',
  foreignHelp:'<path d="M63 33H33a4 4 0 0 0-4 4v17a4 4 0 0 0 4 4h9v9l10-9h11a4 4 0 0 0 4-4V37a4 4 0 0 0-4-4Z"/><path d="M39 46h1m8 0h1m8 0h1"/>',
  touristInfo:'<circle cx="48" cy="47" r="20"/><path d="M48 44v13m0-21v1"/>',
  police:'<path d="M48 26l18 7v13c0 9-6 16-18 23-12-7-18-14-18-23V33z"/><path d="m41 46 5 5 9-10"/>',
  hospital:'<path d="M42 28h12v12h12v12H54v12H42V52H30V40h12z"/>',
};
export function g1MapIconSvg(kind:MapMarkerKind,origin:PlaceOrigin='salon') {
  const {face,shade} = markerPalette[kind];
  const traveler=origin==='traveler';
  const outline=traveler
    ?'M48 99c-5-8-8-12-15-15C18 80 10 67 11 49c0-11 4-21 11-27-2-11 0-19 7-19 7 0 11 6 14 12a48 48 0 0 1 10 0c3-6 7-12 14-12 7 0 9 8 7 19 7 6 11 16 11 27 1 18-7 31-22 35-7 3-10 7-15 15Z'
    :'M48 99C41 88 13 65 13 44a35 35 0 0 1 70 0c0 21-28 44-35 55Z';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="104" viewBox="0 0 96 104">
    <defs><linearGradient id="face" x2="0" y2="1"><stop stop-color="${traveler?'#9770c7':face}"/><stop offset="1" stop-color="${traveler?'#623e99':shade}"/></linearGradient></defs>
    <path d="${outline}" fill="#fffdf5" stroke="${traveler?'#3e285e':'#503b32'}" stroke-width="6" stroke-linejoin="round"/>
    <path d="${outline}" fill="url(#face)" stroke="${traveler?'#f3e4ff':'#fff0c9'}" stroke-width="4" stroke-linejoin="round"/>
    <g fill="none" stroke="#fffdf5" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round">${emblems[kind]}</g>
    ${traveler?'<path d="M19 57h6m46 0h6" stroke="#ffb9ce" stroke-width="5" stroke-linecap="round"/>':'<path d="M25 31a26 26 0 0 1 14-12" fill="none" stroke="#fff8e9" stroke-opacity=".65" stroke-width="3" stroke-linecap="round"/>'}
  </svg>`;
}
export function placeIconUrl(place:StoryPlace) {
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(g1MapIconSvg(mapMarkerKind(place),placeOrigin(place)));
}
