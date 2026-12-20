export const MAX_PAGES = 4;
const MAX_EDGE = 1600;
const QUALITY = 0.8;

/** Why a file could not be used. Translated under `scanError.` */
export class ImageError extends Error {
  readonly code: 'unreadable_file' | 'too_many_pages';

  constructor(code: ImageError['code']) {
    super(code);
    this.name = 'ImageError';
    this.code = code;
  }
}

/** The size to draw at: the long edge is at most `MAX_EDGE`, and small pictures stay as they are. */
export function fitSize(width: number, height: number): { width: number; height: number } {
  const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

async function toJpeg(
  size: { width: number; height: number },
  draw: (canvas: HTMLCanvasElement) => void | Promise<void>,
): Promise<Blob> {
  const canvas = document.createElement('canvas');
  Object.assign(canvas, size);
  await draw(canvas);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new ImageError('unreadable_file'))),
      'image/jpeg',
      QUALITY,
    );
  });
}

/** Drawing on a canvas keeps only the pixels, so location and other photo details are dropped. */
async function fromPicture(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file);
  try {
    const size = fitSize(image.width, image.height);
    return await toJpeg(size, (canvas) => {
      const context = canvas.getContext('2d');
      if (!context) throw new ImageError('unreadable_file');
      // JPEG has no transparency; without this, see-through areas turn black.
      context.fillStyle = '#fff';
      context.fillRect(0, 0, size.width, size.height);
      context.drawImage(image, 0, 0, size.width, size.height);
    });
  } finally {
    image.close();
  }
}

async function fromPdf(file: Blob): Promise<Blob[]> {
  // The legacy build also runs on older Android WebViews.
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > MAX_PAGES) throw new ImageError('too_many_pages');
    const pages: Blob[] = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const page = await pdf.getPage(number);
      const natural = page.getViewport({ scale: 1 });
      const scale = MAX_EDGE / Math.max(natural.width, natural.height);
      const viewport = page.getViewport({ scale });
      const size = { width: Math.round(viewport.width), height: Math.round(viewport.height) };
      pages.push(
        await toJpeg(size, async (canvas) => {
          await page.render({ canvas, viewport }).promise;
        }),
      );
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/** Turns a photo or PDF into small JPEGs that are ready to send. */
export async function prepareFile(file: File): Promise<Blob[]> {
  try {
    return file.type === 'application/pdf' ? await fromPdf(file) : [await fromPicture(file)];
  } catch (error) {
    throw error instanceof ImageError ? error : new ImageError('unreadable_file');
  }
}
