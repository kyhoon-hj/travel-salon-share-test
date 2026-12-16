import type {Map} from 'maplibre-gl';

// White linework on the layer's coloured disc. All shapes use a 24-unit grid.
const paths = {
  camera: 'M3 7H15V17H3Z M15 10L21 7V17L15 14Z',
  ship: 'M3 14L12 10L21 14L18 19H6Z M7 12V7H17V12 M11 7V4H14V7',
  bus: 'M5 4H19V18H5Z M5 12H19 M8 15H9 M15 15H16 M7 18V21 M17 18V21',
  train: 'M6 4H18V16H6Z M7 10H17 M9 17L5 21 M15 17L19 21 M8 19H16',
  earthquake: 'M2 13H7L10 5L13 20L16 10L18 13H22',
  fire: 'M12 3Q12 7 17 10Q20 7 18 6Q24 18 15 21Q5 24 4 15Q3 10 8 7Q7 12 10 12Q13 9 12 3Z',
  alert: 'M12 3L22 20H2Z M12 9V13 M12 16V17',
};

export function addMapGlyph(map: Map, kind: keyof typeof paths) {
  const name = 'travel-glyph-' + kind;
  if (!map.hasImage(name)) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 48;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(2, 2);
    ctx.strokeStyle = '#fffdf5';
    ctx.lineWidth = 2.15;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D(paths[kind]));
    map.addImage(name, ctx.getImageData(0, 0, 48, 48), {pixelRatio: 2});
  }
  return name;
}
