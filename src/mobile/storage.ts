import type { StoredMoment } from './types';
const database = (space:string|null) => new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open(space===null?'one-world-moments':`one-world-moments:${space}`, 2);
  request.onupgradeneeded = () => {
    if (!request.result.objectStoreNames.contains('moments')) request.result.createObjectStore('moments', { keyPath: 'id' });
    request.result.createObjectStore('map-note-images');
  };
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(new Error('사진 저장 공간을 열지 못했어요.'));
});
async function transact<T>(space:string|null,mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>, name = 'moments'): Promise<T> {
  const db = await database(space);
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(name, mode);
    const request = run(transaction.objectStore(name));
    transaction.oncomplete = () => { db.close(); resolve(request.result); };
    transaction.onerror = transaction.onabort = () => { db.close(); reject(new Error('저장 공간을 확인하고 다시 시도해 주세요.')); };
  });
}
export const listMoments = (space:string|null) => transact(space,'readonly', s => s.getAll()) as Promise<StoredMoment[]>;
export const saveMoment = (space:string|null,m: StoredMoment) => transact(space,'readwrite', s => s.put(m));
export const deleteMoment = (space:string|null,id: string) => transact(space,'readwrite', s => s.delete(id));
export const readNotePhoto = (space:string|null,id:string) => transact<Blob|undefined>(space,'readonly',s=>s.get(id),'map-note-images');
export const saveNotePhoto = (space:string|null,id:string,photo:Blob) => transact(space,'readwrite',s=>s.put(photo,id),'map-note-images');
export const deleteNotePhoto = (space:string|null,id:string) => transact(space,'readwrite',s=>s.delete(id),'map-note-images');
