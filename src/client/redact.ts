import { cleanJpeg, maxPhotoSide, maxPhotoBytes } from '../content/images';

export type Box = { x: number; y: number; width: number; height: number };
type Detector = new () => { detect(source: HTMLCanvasElement): Promise<{ boundingBox: Box }[]> };

export function canvas(width: number, height: number) {
  const output = document.createElement('canvas');
  output.width = width;
  output.height = height;
  return output;
}

export async function readPhoto(file: File) {
  if (file.size > 20 * 1024 * 1024 || !/^image\/(jpeg|png|webp|hei[cf])$/.test(file.type)) {
    throw new Error('Choose a supported photo up to 20 MB.');
  }
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    if (bitmap.width * bitmap.height > 50_000_000) throw new Error('Photo too large');
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
    const source = canvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
    const ctx = source.getContext('2d', { alpha: false })!;
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, source.width, source.height);
    ctx.drawImage(bitmap, 0, 0, source.width, source.height);
    return source;
  } finally {
    bitmap.close();
  }
}

function padded(box: Box): Box {
  const pad = Math.ceil(Math.max(box.width, box.height) * 0.16) + 6;
  return { x: box.x - pad, y: box.y - pad, width: box.width + pad * 2, height: box.height + pad * 2 };
}

export async function detectDetails(source: HTMLCanvasElement): Promise<Box[]> {
  const { BarcodeDetector, FaceDetector } = window as Window & { BarcodeDetector?: Detector; FaceDetector?: Detector };
  const boxes: Box[] = [];
  for (const Detector of [BarcodeDetector, FaceDetector]) {
    if (!Detector) continue;
    try {
      const detections = await new Detector().detect(source);
      boxes.push(...detections.map(result => padded(result.boundingBox)));
    } catch {
      // Native detectors are unavailable on some devices. Manual review remains mandatory.
    }
  }
  try {
    const { default: jsQR } = await import('jsqr');
    const scale = Math.min(1, 1000 / Math.max(source.width, source.height));
    const scan = canvas(Math.round(source.width * scale), Math.round(source.height * scale));
    const ctx = scan.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, scan.width, scan.height);
    const qr = jsQR(ctx.getImageData(0, 0, scan.width, scan.height).data, scan.width, scan.height);
    if (qr) {
      const { topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner } = qr.location;
      const corners = [topLeftCorner, topRightCorner, bottomLeftCorner, bottomRightCorner];
      const xs = corners.map(point => point.x / scale);
      const ys = corners.map(point => point.y / scale);
      const x = Math.min(...xs);
      const y = Math.min(...ys);
      boxes.push(padded({ x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }));
    }
  } catch {
    // A failed scan never bypasses selection or explicit preview approval.
  }
  return boxes;
}

export function cover(ctx: CanvasRenderingContext2D, box: Box) {
  // Round outwards so a fractional coordinate cannot leave a partly visible edge.
  const x = Math.floor(box.x);
  const y = Math.floor(box.y);
  ctx.fillStyle = '#000';
  ctx.fillRect(x, y, Math.ceil(box.x + box.width) - x, Math.ceil(box.y + box.height) - y);
}

export async function encodePhoto(source: HTMLCanvasElement, selection: Box, masks: Box[]) {
  // The new canvas receives only selected pixels. Blackouts are permanent pixels,
  // applied before resizing and encoding. No original file bytes enter the result.
  const cropped = canvas(selection.width, selection.height);
  const ctx = cropped.getContext('2d', { alpha: false })!;
  ctx.drawImage(source, selection.x, selection.y, selection.width, selection.height, 0, 0, cropped.width, cropped.height);
  for (const box of masks) cover(ctx, { ...box, x: box.x - selection.x, y: box.y - selection.y });
  let scale = Math.min(1, maxPhotoSide / Math.max(cropped.width, cropped.height));
  for (const quality of [0.9, 0.8, 0.72, 0.72, 0.72]) {
    const result = canvas(Math.max(1, Math.round(cropped.width * scale)), Math.max(1, Math.round(cropped.height * scale)));
    result.getContext('2d', { alpha: false })!.drawImage(cropped, 0, 0, result.width, result.height);
    const blob = await new Promise<Blob | null>(resolve => result.toBlob(resolve, 'image/jpeg', quality));
    if (!blob || blob.type !== 'image/jpeg') throw new Error('JPEG encoding unavailable');
    if (blob.size > maxPhotoBytes) {
      if (quality === 0.72) scale *= 0.75;
      continue;
    }
    const bytes = cleanJpeg(new Uint8Array(await blob.arrayBuffer()));
    let binary = '';
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return btoa(binary);
  }
  throw new Error('Photo is too large. Select a smaller area.');
}
