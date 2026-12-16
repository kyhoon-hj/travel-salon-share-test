export type TravelPropName = 'camera' | 'map' | 'binoculars' | 'album';

export function TravelProp({name}: {name: TravelPropName}) {
  return <img className="travel-prop" src={`/assets/moa/${name}.webp`} alt="" width="48" height="48" draggable={false}/>;
}
