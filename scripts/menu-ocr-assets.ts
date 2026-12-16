import {createRequire} from 'node:module';
import {createReadStream} from 'node:fs';
import {readFile} from 'node:fs/promises';
import path from 'node:path';
import type {Plugin} from 'vite';

const resolve=createRequire(import.meta.url).resolve;
const core=path.dirname(resolve('tesseract.js-core/package.json'));
const assets=new Map([
  ['worker.min.js',resolve('tesseract.js/dist/worker.min.js')],
  ...['lstm','simd-lstm','relaxedsimd-lstm'].map(variant=>{
    const name=`tesseract-core-${variant}.wasm.js`;
    return [name,path.join(core,name)] as const;
  }),
  ...['kor','eng'].map(language=>{
    const name=language+'.traineddata.gz';
    return [name,path.join(path.dirname(resolve(`@tesseract.js-data/${language}/package.json`)),'4.0.0_best_int',name)] as const;
  }),
  ['LICENSE-tesseract.js.txt',path.join(path.dirname(resolve('tesseract.js/package.json')),'LICENSE.md')],
  ['LICENSE-tesseract-core.txt',path.join(core,'LICENSE')],
]);

export function menuOcrAssets():Plugin {
  const prefix='assets/menu-ocr/';
  return {
    name:'travel-salon-menu-ocr-assets',
    configureServer(server){
      server.middlewares.use('/'+prefix.slice(0,-1),(req,res,next)=>{
        const name=req.url?.split('?')[0].slice(1)??'',file=assets.get(name);
        if(!file){next();return;}
        res.setHeader('Content-Type',name.endsWith('.js')?'application/javascript':'application/octet-stream');
        createReadStream(file).on('error',next).pipe(res);
      });
    },
    async generateBundle(){
      for(const [name,file] of assets){
        this.emitFile({type:'asset',fileName:prefix+name,source:await readFile(file)});
      }
    },
  };
}
