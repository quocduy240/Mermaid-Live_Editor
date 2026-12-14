// src/domain/PngImage.ts
import { InvalidImageError } from './errors';

export const MAX_PNG_BYTES = 5 * 1024 * 1024;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function decodeBase64(input: string): Uint8Array {
  const clean = input.replace(/^data:image\/png;base64,/i, '').replace(/\s+/g, '');
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) {
    throw new InvalidImageError('PNG snapshot is not valid base64');
  }
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export class PngImage {
  private constructor(readonly bytes: Uint8Array) {}

  static fromBase64(base64: string): PngImage {
    // Cheap size guard before decoding (base64 is ~4/3 of the binary size)
    if (base64.length > Math.ceil((MAX_PNG_BYTES * 4) / 3) + 64) {
      throw new InvalidImageError('PNG snapshot is too large');
    }
    return PngImage.fromBytes(decodeBase64(base64));
  }

  static fromBytes(bytes: Uint8Array): PngImage {
    if (bytes.length > MAX_PNG_BYTES) {
      throw new InvalidImageError('PNG snapshot is too large');
    }
    const valid = PNG_SIGNATURE.every((byte, index) => bytes[index] === byte);
    if (!valid) {
      throw new InvalidImageError('Snapshot is not a PNG image');
    }
    return new PngImage(bytes);
  }
}
