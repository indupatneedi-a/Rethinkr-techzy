/**
 * Lightweight client-side image compression for poor / rural internet connectivity.
 * Resizes large smartphone photos down to max 960px JPEG before upload.
 */
export async function compressImage(file, maxWidth = 960, quality = 0.78) {
  const originalKB = Math.round(file.size / 1024);

  if (!file.type.startsWith('image/') || file.size < 160 * 1024) {
    return {
      file,
      originalKB,
      compressedKB: originalKB,
      savedPercent: 0,
    };
  }

  return new Promise((resolve) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width > maxWidth) {
        height = Math.round((height * maxWidth) / width);
        width = maxWidth;
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve({ file, originalKB, compressedKB: originalKB, savedPercent: 0 });
            return;
          }
          const cleanName = (file.name || 'plastic-scan').replace(/\.[^.]+$/, '') + '.jpg';
          const compressedFile = new File([blob], cleanName, { type: 'image/jpeg' });
          const compressedKB = Math.round(compressedFile.size / 1024);
          const savedPercent = Math.max(0, Math.round(((file.size - compressedFile.size) / file.size) * 100));
          resolve({ file: compressedFile, originalKB, compressedKB, savedPercent });
        },
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve({ file, originalKB, compressedKB: originalKB, savedPercent: 0 });
    };
    img.src = url;
  });
}
