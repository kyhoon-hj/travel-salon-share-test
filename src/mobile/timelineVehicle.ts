/** Supplied G1 renders stay crisp at every map bearing without an extra WebGL scene. */
export const vehicleMarkup=(mode:'car'|'plane')=>`<img src="/assets/g1/${mode==='plane'?'airplane':'car'}.webp" width="64" height="56" alt="" draggable="false"/>`;
