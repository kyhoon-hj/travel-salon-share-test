import {useEffect, useRef, useState} from 'react';
import {Camera} from 'lucide-react';
import {photoComposerCopy} from './photoComposerCopy';
import type {TravelLanguage} from './travelPreferences';

export function PhotoCamera({onCapture,language}: {onCapture: (file: File) => void;language:TravelLanguage}) {
  const copy=photoComposerCopy[language];
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [taking, setTaking] = useState(false);
  const [error, setError] = useState<'cameraUnavailable'|'cameraPermission'|'cameraError'|'cameraCaptureError'|null>(null);

  useEffect(() => {
    const preview = video.current;
    if (!preview) return;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) {
      setError('cameraUnavailable');
      return;
    }
    let stream: MediaStream | undefined;
    let closed = false;

    async function start(preview: HTMLVideoElement, media: MediaDevices) {
      try {
        const result = await media.getUserMedia({video: {facingMode: {ideal: 'environment'}}, audio: false});
        if (closed) {
          result.getTracks().forEach(track => track.stop());
          return;
        }
        stream = result;
        preview.srcObject = result;
        await preview.play();
      } catch (cause) {
        stream?.getTracks().forEach(track => track.stop());
        if (closed) return;
        setError(cause instanceof DOMException && cause.name === 'NotAllowedError'?'cameraPermission':'cameraError');
      }
    }
    void start(preview,media);
    return () => {
      closed = true;
      stream?.getTracks().forEach(track => track.stop());
      preview.srcObject = null;
    };
  }, []);

  function capture() {
    const frame = video.current;
    if (!frame?.videoWidth || !frame.videoHeight || taking) return;
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1600 / Math.max(frame.videoWidth, frame.videoHeight));
    canvas.width = Math.round(frame.videoWidth * scale);
    canvas.height = Math.round(frame.videoHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) {
      setError('cameraCaptureError');
      return;
    }
    setError(null);
    context.drawImage(frame, 0, 0, canvas.width, canvas.height);
    setTaking(true);
    canvas.toBlob(blob => {
      if (!video.current) return;
      if (blob) onCapture(new File([blob], 'travel-photo.jpg', {type: 'image/jpeg'}));
      else {
        setTaking(false);
        setError('cameraCaptureError');
      }
    }, 'image/jpeg', .9);
  }

  return <div className="photo-camera">
    <video ref={video} aria-label={copy.cameraPreview} playsInline muted hidden={!ready} onPlaying={() => setReady(true)}/>
    {!ready && !error && <p role="status">{copy.cameraLoading}</p>}
    {error && <p className="inline-error" role="alert">{copy[error]}</p>}
    <button type="button" className="primary full" disabled={!ready || taking} onClick={capture}><Camera size={20}/>{copy.capture}</button>
  </div>;
}
