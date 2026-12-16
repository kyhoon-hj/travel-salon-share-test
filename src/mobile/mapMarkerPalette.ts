import type {MapMarkerKind} from './g1MapStyle';

// Shared by the flat map sprites, category legend and elevated models.
export const markerPalette: Record<MapMarkerKind, {face:string; shade:string}> = {
  museum:   {face:'#3d87c5', shade:'#214873'},
  pavilion: {face:'#d59431', shade:'#795021'},
  place:    {face:'#c13c66', shade:'#782441'},
  shop:     {face:'#d66542', shade:'#803a2c'},
  event:    {face:'#9263bd', shade:'#523773'},
  airport:  {face:'#287cca', shade:'#163d76'},
  terminal: {face:'#277b85', shade:'#19495a'},
  rail:     {face:'#435fd0', shade:'#242f77'},
  metro:    {face:'#087d76', shade:'#0b494b'},
  cityHall: {face:'#627187', shade:'#344055'},
  diplomatic: {face:'#774aad', shade:'#432364'},
  residentCenter: {face:'#685fc5', shade:'#423877'},
  foreignHelp: {face:'#a74973', shade:'#683051'},
  touristInfo: {face:'#bb621b', shade:'#7a3b16'},
  police: {face:'#2354aa', shade:'#14346b'},
  hospital: {face:'#ba3153', shade:'#761c34'},
};
