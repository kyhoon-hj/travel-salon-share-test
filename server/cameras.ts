import type { Express } from 'express';
import { mountCameraCatalog, officialCamera } from './camera-catalog.ts';

export function mountCameras(app: Express) {
  mountCameraCatalog(app);
  app.get('/api/v2/cameras/:id/playback',async (req,res)=>{
    res.set('Cache-Control','no-store');
    const camera=await officialCamera(String(req.params.id));
    if (!camera) {
      res.status(404).json({message:'공개 데이터에서 재생 주소를 찾지 못했어요.'});
      return;
    }
    res.json({kind:camera.mediaType,url:camera.mediaUrl,source:camera.attribution});
  });
}
