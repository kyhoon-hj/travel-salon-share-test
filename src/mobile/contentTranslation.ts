export const CONTENT_LANGUAGES = {
  ko:'한국어',en:'English',ja:'日本語','zh-Hans':'简体中文','zh-Hant':'繁體中文',
  es:'Español',fr:'Français',vi:'Tiếng Việt',th:'ภาษาไทย',id:'Bahasa Indonesia',
} as const;
export type ContentLanguage = keyof typeof CONTENT_LANGUAGES;
export function isContentLanguage(value:unknown):value is ContentLanguage {
  return typeof value==='string'&&Object.hasOwn(CONTENT_LANGUAGES,value);
}
export function detectContentLanguage(preferred:readonly string[]):ContentLanguage {
  for (const locale of preferred) {
    const tag=locale.toLowerCase(), base=tag.split('-')[0];
    if (base==='zh') return /^zh-(?:hant|tw|hk|mo)(?:-|$)/.test(tag)?'zh-Hant':'zh-Hans';
    if (isContentLanguage(base)) return base;
  }
  return 'en';
}
export type FieldTranslation = {fields:string[];changed:boolean;models:('argos'|'opus')[]};
export type DiaryTranslation = {title:string;body:string;stops:{position:number;title:string;memo:string}[];changed:boolean;models:FieldTranslation['models']};
export type DiaryCommentTranslation = {body:string;changed:boolean;models:FieldTranslation['models']};
