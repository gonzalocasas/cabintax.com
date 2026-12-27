export const maxPhotos = 3;
export const maxPhotoBytes = 320 * 1024;
export const maxPhotoSide = 1440;
export const maxPhotoChars = 4 * Math.ceil(maxPhotoBytes / 3);

// Accept only single-frame baseline JPEGs. Rebuild the byte stream from the
// image segments, excluding application data, comments and trailing bytes.
export function cleanJpeg(bytes: Uint8Array): Uint8Array {
  const invalid = () => { throw new Error('Unsupported JPEG'); };
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return invalid();
  const output = new Uint8Array(bytes.length);
  output.set(bytes.subarray(0, 2));
  let used = 2;
  let offset = 2;
  let frame = false;
  let quantisation = false;
  let huffman = false;
  while (offset + 4 <= bytes.length) {
    if (bytes[offset] !== 0xff) return invalid();
    const marker = bytes[offset + 1];
    const length = bytes[offset + 2] * 256 + bytes[offset + 3];
    const end = offset + 2 + length;
    if (length < 2 || end > bytes.length) return invalid();
    if (marker === 0xc0) {
      if (frame || length !== 17 || bytes[offset + 4] !== 8 || bytes[offset + 9] !== 3) return invalid();
      const height = bytes[offset + 5] * 256 + bytes[offset + 6];
      const width = bytes[offset + 7] * 256 + bytes[offset + 8];
      if (Math.min(width, height) < 1 || Math.max(width, height) > maxPhotoSide) return invalid();
      frame = true;
    } else if (marker === 0xdb) {
      quantisation = true;
    } else if (marker === 0xc4) {
      huffman = true;
    } else if (marker === 0xda) {
      if (!frame || !quantisation || !huffman || length !== 12 || bytes[offset + 4] !== 3) return invalid();
      for (let i = end; i + 1 < bytes.length; i++) {
        if (bytes[i] !== 0xff) continue;
        const code = bytes[++i];
        if (code === 0xd9) {
          if (i === end + 1) return invalid();
          output.set(bytes.subarray(offset, i + 1), used);
          return output.slice(0, used + i + 1 - offset);
        }
        if (code !== 0 && (code < 0xd0 || code > 0xd7)) return invalid();
      }
      return invalid();
    } else if (marker === 0xfe || (marker >= 0xe0 && marker <= 0xef)) {
      offset = end;
      continue;
    } else if (marker !== 0xdd || length !== 4) {
      return invalid();
    }
    output.set(bytes.subarray(offset, end), used);
    used += end - offset;
    offset = end;
  }
  return invalid();
}

export function isCleanPhoto(value: string) {
  if (value.length > maxPhotoChars || value.length % 4 !== 0) return false;
  try {
    const binary = atob(value);
    if (binary.length > maxPhotoBytes || btoa(binary) !== value) return false;
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return cleanJpeg(bytes).length === bytes.length;
  } catch {
    return false;
  }
}
