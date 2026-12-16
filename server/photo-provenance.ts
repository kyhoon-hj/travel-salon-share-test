// Legacy source fixtures stay in storage, but must not appear as community activity.
const SOURCE_PHOTO_IDS=['human-evt-jeju-04','human-evt-seoul-03','human-evt-suwon-02','human-evt-uiwang-01'];
export function realPhotoSql(alias='') {
  if(alias&&!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(alias))throw Error('Invalid SQL alias');
  const prefix=alias?alias+'.':'';
  return `(${prefix}id NOT IN (${SOURCE_PHOTO_IDS.map(id=>`'${id}'`).join(',')}) AND ${prefix}id NOT LIKE 'diary-%' AND lower(${prefix}photoUrl) NOT LIKE '/seed-images/%')`;
}
