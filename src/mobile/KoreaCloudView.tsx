import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { apiAssetUrl, apiFetch } from '../utils/api';
import type { KoreaCloudFrames } from './worldData';

const endpoint = '/api/v2/world/clouds/korea';
const observedTime = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' });

export function KoreaCloudView() {
  const [data, setData] = useState<KoreaCloudFrames | null>(null);
  const [index, setIndex] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [imageId, setImageId] = useState<string | null>(null);
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const frame = data?.frames[index];

  useEffect(() => {
    const controller = new AbortController();
    setBusy(true);
    setError(false);
    setFailedImage(null);
    void (async () => {
      try {
        const response = await apiFetch(endpoint, { signal: controller.signal });
        if (!response.ok) throw Error('SATELLITE_UNAVAILABLE');
        const next: KoreaCloudFrames = await response.json();
        if (!next.frames?.length) throw Error('SATELLITE_EMPTY');
        if (controller.signal.aborted) return;
        setIndex(next.frames.length - 1);
        setData(next);
      } catch {
        if (controller.signal.aborted) return;
        setData(null);
        setError(true);
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    })();
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!frame) return;
    const timer = window.setTimeout(() => setImageId(frame.id), 180);
    return () => window.clearTimeout(timer);
  }, [frame]);

  return <div className="world-korea-cloud">
    <button className="primary full" disabled={busy} onClick={() => setRefresh(value => value + 1)}>
      <RefreshCw size={18}/>{busy ? '관측 자료를 가져오는 중…' : '최신 한반도 관측 보기'}
    </button>
    {error && <p className="world-info" role="status">한반도 관측을 불러오지 못했어요. 전 세계 구름을 보거나 다시 시도해 주세요.</p>}
    {data && frame && <>
      {imageId === frame.id && failedImage !== frame.id && <img key={frame.id + ':' + refresh}
        className="world-satellite-image" src={apiAssetUrl(endpoint + '/' + frame.id)}
        alt="천리안 2A가 촬영한 한반도 적외 관측 영상" onError={() => setFailedImage(frame.id)}/>}
      {failedImage === frame.id && <p className="world-info" role="status">이 시각의 영상을 불러오지 못했어요. 다른 관측 시각을 골라 주세요.</p>}
      <label className="world-slider">{observedTime.format(new Date(frame.at))} 관측 (한국 시간)
        {data.frames.length > 1 && <input type="range" aria-label="한반도 위성 관측 시간" min={0} max={data.frames.length - 1} value={index} onChange={event => setIndex(Number(event.target.value))}/>}
      </label>
      <p className="world-credit"><a href={data.sourceUrl} target="_blank" rel="noreferrer">{data.source}</a> · <a href="https://www.weather.go.kr/kma/guide/copyright.jsp" target="_blank" rel="noreferrer">이용 조건</a></p>
    </>}
  </div>;
}
