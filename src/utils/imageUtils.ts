export const MAX_IMAGE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_DECODED_PIXELS = 40_000_000;

/**
 * Validates and downscales a user-uploaded or pasted raster image to a JPEG data URL.
 * Rejects SVG uploads (which can carry embedded scripts), oversized pixel dimensions, and files above 15 MB.
 */
export function downscaleImageFile(file: File, maxEdge = 1600): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Unsupported file type. Please choose a PNG, JPEG, or WebP image.'));
      return;
    }
    if (file.type === 'image/svg+xml' || /\.svg$/i.test(file.name)) {
      reject(new Error('SVG images are not supported for safety. Please upload a PNG or JPEG.'));
      return;
    }
    if (file.size > MAX_IMAGE_FILE_BYTES) {
      reject(new Error('Image is too large (max 15 MB).'));
      return;
    }

    const useObjectUrl =
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function' &&
      typeof URL.revokeObjectURL === 'function';

    const decodeFromSrc = (src: string, cleanup?: () => void) => {
      const img = new Image();
      img.onerror = () => {
        cleanup?.();
        reject(new Error('Invalid image file'));
      };
      img.onload = () => {
        let off: HTMLCanvasElement | null = null;
        try {
          const naturalW = img.naturalWidth || img.width;
          const naturalH = img.naturalHeight || img.height;
          if (naturalW * naturalH > MAX_DECODED_PIXELS) {
            reject(new Error('Image resolution is too large to process safely.'));
            return;
          }
          const scale = Math.min(1, maxEdge / Math.max(naturalW, naturalH, 1));
          const w = Math.max(1, Math.round(naturalW * scale));
          const h = Math.max(1, Math.round(naturalH * scale));
          off = document.createElement('canvas');
          off.width = w;
          off.height = h;
          const ctx = off.getContext('2d');
          if (!ctx) {
            reject(new Error('Canvas 2D context unavailable for image processing.'));
            return;
          }
          // Fill white background before drawing so transparent PNG/WebP notes do not turn solid black in JPEG.
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          resolve(off.toDataURL('image/jpeg', 0.86));
        } catch (err) {
          reject(err instanceof Error ? err : new Error('Failed to process image file.'));
        } finally {
          cleanup?.();
          if (off) {
            off.width = 0;
            off.height = 0;
          }
        }
      };
      img.src = src;
    };

    if (useObjectUrl) {
      const objUrl = URL.createObjectURL(file);
      decodeFromSrc(objUrl, () => URL.revokeObjectURL(objUrl));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => decodeFromSrc(String(reader.result));
    reader.readAsDataURL(file);
  });
}
