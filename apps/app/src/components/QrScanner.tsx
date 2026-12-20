import jsQR from 'jsqr';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/** Reads a QR code from a video frame or a picture. */
function readCode(source: HTMLVideoElement | ImageBitmap, width: number, height: number) {
  // Phone cameras deliver far more pixels than a QR code needs.
  const scale = Math.min(1, 1000 / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || canvas.width === 0 || canvas.height === 0) return undefined;
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  return jsQR(data, canvas.width, canvas.height)?.data;
}

// eslint-disable-next-line react-refresh/only-export-components
export async function readCodeFromImage(file: File): Promise<string | undefined> {
  const image = await createImageBitmap(file);
  try {
    return readCode(image, image.width, image.height);
  } finally {
    image.close();
  }
}

export default function QrScanner({ onCode }: { onCode: (text: string) => void }) {
  const { t } = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const [failed, setFailed] = useState(false);
  const report = useRef(onCode);
  useEffect(() => {
    report.current = onCode;
  }, [onCode]);

  useEffect(() => {
    let stream: MediaStream | undefined;
    let stopped = false;
    const timer = setInterval(() => {
      const element = video.current;
      if (!element || element.readyState < element.HAVE_CURRENT_DATA) return;
      const text = readCode(element, element.videoWidth, element.videoHeight);
      if (text) {
        clearInterval(timer);
        report.current(text);
      }
    }, 250);
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'environment' },
        });
        if (stopped || !video.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        video.current.srcObject = stream;
        await video.current.play();
      } catch {
        if (!stopped) setFailed(true);
      }
    })();
    return () => {
      stopped = true;
      clearInterval(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  if (failed) {
    return <p className="rounded-xl bg-amber-tint p-4 text-amber">{t('import.noCamera')}</p>;
  }
  return (
    <video
      ref={video}
      muted
      playsInline
      aria-label={t('import.camera')}
      className="aspect-square w-full rounded-[20px] bg-black object-cover"
    />
  );
}
