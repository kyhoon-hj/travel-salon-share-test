import { loadEnv } from 'vite';

export const tossWebDir = 'output/toss/web';
export const tossBuildStamp = 'toss-build.json';

export function readTossEnv() {
  return loadEnv('toss', process.cwd(), '');
}

export function isTossAppName(value: string | undefined) {
  return /^[a-z0-9][a-z0-9-]{1,60}$/.test(value?.trim() ?? '');
}

export function tossHttpsOrigin(value: string | undefined) {
  const url = value ? URL.parse(value.trim()) : null;
  if (!url || url.protocol !== 'https:' || url.pathname !== '/' || url.username ||
      url.password || url.search || url.hash || ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    return null;
  }
  return url.origin;
}

export function tossBundleConfig() {
  const env = readTossEnv();
  const appName = env.TOSS_APP_NAME?.trim();
  if (!appName || !isTossAppName(appName)) {
    throw new Error('토스 콘솔의 실제 appName을 TOSS_APP_NAME에 설정해 주세요.');
  }
  const apiOrigin = tossHttpsOrigin(env.VITE_API_BASE_URL);
  if (!apiOrigin) {
    throw new Error('VITE_API_BASE_URL에 토스 앱에서 접속 가능한 HTTPS 서버 주소를 설정해 주세요.');
  }
  if (env.AIT_DEBUG_BUILD === '1') {
    throw new Error('토스 출시용 패키징에서는 AIT_DEBUG_BUILD를 꺼 주세요.');
  }
  return { appName, apiOrigin };
}
