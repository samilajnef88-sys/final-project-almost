/**
 * Square texture crop utility for uploaded enemy photos.
 * - Supports JPG, PNG, WEBP including transparent PNG alpha channel.
 * - Defaults cropFocusY to 0.32 (upper-center bias) so portraits automatically frame the face!
 * - Outputs a clean 512x512 PNG data URL optimized for GPU texture upload.
 */
export const SQUARE_TEXTURE_SIZE = 512;

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not decode uploaded image.'));
    img.src = src;
  });
}

/**
 * Crops an image into a square PNG data URL while preserving alpha transparency
 * and centering on the chosen face focus point (focusX, focusY in [0..1], zoom >= 1).
 */
export async function cropImageToSquareDataUrl(
  srcDataUrl: string,
  focusX = 0.5,
  focusY = 0.32,
  zoom = 1.0,
  outputSize = SQUARE_TEXTURE_SIZE,
): Promise<string> {
  const img = await loadImageElement(srcDataUrl);
  const iw = img.naturalWidth || img.width;
  const ih = img.naturalHeight || img.height;
  if (iw === 0 || ih === 0) {
    throw new Error('Image has invalid dimensions.');
  }

  const canvas = document.createElement('canvas');
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d')!;
  // Clear with full alpha so transparent PNG cutouts remain transparent in 3D
  ctx.clearRect(0, 0, outputSize, outputSize);

  const safeZoom = Math.max(1, Math.min(3, zoom));
  const minDim = Math.min(iw, ih);
  const srcSize = minDim / safeZoom;

  // Compute top-left crop coordinates clamped within image bounds
  const desiredCenterX = iw * Math.max(0, Math.min(1, focusX));
  const desiredCenterY = ih * Math.max(0, Math.min(1, focusY));
  const sx = Math.max(0, Math.min(iw - srcSize, desiredCenterX - srcSize / 2));
  const sy = Math.max(0, Math.min(ih - srcSize, desiredCenterY - srcSize / 2));

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, srcSize, srcSize, 0, 0, outputSize, outputSize);

  // PNG preserves transparency cleanly for cutout stickers / memes
  return canvas.toDataURL('image/png');
}

/**
 * Validates that an uploaded file is a supported image format (JPG, PNG, WEBP).
 */
export function isSupportedImageFile(file: File): boolean {
  const okTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
  if (okTypes.includes(file.type.toLowerCase())) return true;
  return /\.(jpe?g|png|webp)$/i.test(file.name);
}
