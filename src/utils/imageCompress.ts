export interface CompressOptions {
  maxSize: number;
  quality: number;
  maxChars: number;
}

export async function compressImageToDataUrl(
  file: File,
  opts: CompressOptions
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('অনুগ্রহ করে একটি সঠিক ছবি (JPG, PNG বা WebP) নির্বাচন করুন।');
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error('ছবির সাইজ অনেক বড় (সর্বোচ্চ ১২ MB)।');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ছবিটি পড়া যায়নি।'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('ছবিটি লোড করা যায়নি।'));
    el.src = dataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;
  const maxDim = Math.max(width, height);
  if (maxDim > opts.maxSize) {
    const ratio = opts.maxSize / maxDim;
    width = Math.max(1, Math.round(width * ratio));
    height = Math.max(1, Math.round(height * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ছবি প্রসেস করা যায়নি।');
  }
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = opts.quality;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > opts.maxChars && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }

  // If still slightly oversized, downscale dimensions by 20% and re-encode
  let scale = 0.8;
  while (result.length > opts.maxChars && scale >= 0.4) {
    canvas.width = Math.max(120, Math.round(width * scale));
    canvas.height = Math.max(120, Math.round(height * scale));
    const c2 = canvas.getContext('2d');
    if (!c2) break;
    c2.fillStyle = '#FFFFFF';
    c2.fillRect(0, 0, canvas.width, canvas.height);
    c2.drawImage(img, 0, 0, canvas.width, canvas.height);
    result = canvas.toDataURL('image/jpeg', 0.6);
    scale -= 0.15;
  }

  if (result.length > opts.maxChars) {
    throw new Error('ছবিটি আরও ছোট করে আপলোড করুন।');
  }
  return result;
}
