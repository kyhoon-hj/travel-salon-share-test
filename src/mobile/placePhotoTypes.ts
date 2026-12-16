export type PlacePhoto={url:string;sourceUrl:string;author:string;license:string;licenseUrl:string;title:string;provider:'Wikimedia Commons'|'의왕시';width?:number;height?:number};
export type PlacePhotoResult={photo:PlacePhoto|null;communityPhotoUrl?:string;status:'available'|'unavailable';checkedAt:string};
