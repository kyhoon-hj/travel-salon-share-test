import type {AlbumItemResponse} from '@apps-in-toss/web-framework';

// The SDK may supply a data URI or just the base64 payload. Neither is a network URL.
export async function albumImageFile(item: Pick<AlbumItemResponse,'id'|'dataUri'>) {
  const uri=item.dataUri.startsWith('data:')?item.dataUri:'data:image/jpeg;base64,'+item.dataUri;
  if(!/^data:image\/(?:jpeg|png|webp|heic|heif);base64,/i.test(uri))throw Error('지원하지 않는 사진 형식이에요.');
  const blob=await (await fetch(uri)).blob();
  return new File([blob],item.id,{type:blob.type});
}

const albumUnavailable = '앨범에서 사진을 가져오지 못했어요. 다시 시도하거나 원본 파일에서 골라 주세요.';

export class TossAlbumError extends Error {
  constructor(readonly reason:'permission'|'unavailable',message:string){super(message);}
}

export async function pickTossPhotos(maxCount: number) {
  const { Device, FetchAlbumPhotosPermissionError } = await import('@apps-in-toss/web-framework')
    .catch(() => { throw new TossAlbumError('unavailable',albumUnavailable); });
  const options = { maxCount, maxWidth: 2048, base64: true };
  try {
    const images = Device.getAlbumItems.isSupported()
      ? (await Device.getAlbumItems({ ...options, types: ['PHOTO'] })).filter(item => item.type === 'PHOTO')
      : await Device.getPhotos(options);
    const files: File[] = [];
    for (const image of images.slice(0, maxCount)) files.push(await albumImageFile(image));
    return files;
  } catch (error) {
    const code = (error as {code?: string} | null)?.code;
    if (error instanceof FetchAlbumPhotosPermissionError || code === 'NOT_ALLOWED' || code === 'PERMISSION_DENIED') {
      throw new TossAlbumError('permission','사진 접근을 허용한 뒤 다시 고르거나 원본 파일에서 골라 주세요.');
    }
    throw new TossAlbumError('unavailable',albumUnavailable);
  }
}

export async function takeTossPhoto() {
  const {Device} = await import('@apps-in-toss/web-framework');
  if (typeof Device.openCamera !== 'function') return undefined;
  const photo = await Device.openCamera({maxWidth: 1600, base64: true});
  return photo?.dataUri ? albumImageFile(photo) : null;
}
