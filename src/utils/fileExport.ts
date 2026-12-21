export function isNativeCapacitor(): boolean {
  if (typeof window === 'undefined') return false;
  const win = window as Window & {
    Capacitor?: { isNativePlatform?: () => boolean; getPlatform?: () => string };
  };
  if (typeof win.Capacitor?.isNativePlatform === 'function') {
    return Boolean(win.Capacitor.isNativePlatform());
  }
  const proto = window.location?.protocol || '';
  return proto === 'capacitor:' || proto === 'ionic:' || proto === 'file:';
}

export function isEmbeddedWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /; wv\)/i.test(ua) ||
    /\b(FBAN|FBAV|Instagram|Line|MicroMessenger|wv)\b/i.test(ua) ||
    (isNativeCapacitor() && /Android/i.test(ua))
  );
}

export async function saveBlobFile(
  blob: Blob,
  filename: string,
  shareTitle?: string
): Promise<'shared' | 'downloaded'> {
  const safeFilename = filename.trim() || 'download';

  // Android WebView / Capacitor often ignores <a download href="blob:...">.
  // Prefer the native share sheet so users can Save to Files, Drive, Word, or WhatsApp.
  if (isNativeCapacitor() && typeof navigator !== 'undefined' && typeof File !== 'undefined') {
    const file = new File([blob], safeFilename, {
      type: blob.type || 'application/octet-stream',
    });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };
    if (typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
      try {
        await nav.share({
          files: [file],
          title: shareTitle || safeFilename,
        });
        return 'shared';
      } catch (err) {
        if ((err as { name?: string } | null)?.name === 'AbortError') {
          return 'shared';
        }
        // Fall through to anchor download if share fails for any non-cancel reason.
      }
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFilename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  // Delay revoke so mobile Chrome/WebView finishes reading the blob stream.
  setTimeout(() => URL.revokeObjectURL(url), 3500);
  return 'downloaded';
}
