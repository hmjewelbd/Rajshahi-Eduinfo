import { useEffect, useRef, useState } from 'react';
import { ModalBackButton } from './ModalBackButton';
import {
  Check,
  Crop,
  RotateCcw,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { toBengaliDigits } from '../types';

export type CropPresetId = 'circle' | 'card' | 'wide';

const PRESETS: { id: CropPresetId; label: string; aspect: number; round?: boolean }[] = [
  { id: 'circle', label: '১:১ গোল', aspect: 1, round: true },
  { id: 'card', label: '৪:৩ কার্ড', aspect: 4 / 3 },
  { id: 'wide', label: '১৬:৯ কভার', aspect: 16 / 9 },
];

interface Props {
  src: string;
  initialPreset?: CropPresetId;
  allowAspectSwitch?: boolean;
  maxSize?: number;
  maxChars?: number;
  title?: string;
  onCancel: () => void;
  onConfirm: (dataUrl: string) => void;
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

export function ImageCropModal({
  src,
  initialPreset = 'circle',
  allowAspectSwitch = true,
  maxSize = 640,
  maxChars = 180000,
  title = 'ছবি ক্রপ ও সাইজ ঠিক করুন',
  onCancel,
  onConfirm,
}: Props) {
  const [presetId, setPresetId] = useState<CropPresetId>(initialPreset);
  const [zoom, setZoom] = useState(1.1);
  const [rotation, setRotation] = useState(0); // 0, 90, 180, 270
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const [exporting, setExporting] = useState(false);
  const [dragging, setDragging] = useState(false);

  const dragStartRef = useRef({ x: 0, y: 0, ox: 0, oy: 0 });
  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];

  // Container pixel dimensions for preview frame
  const frameWidth = preset.aspect >= 1.5 ? 320 : preset.aspect > 1.1 ? 300 : 240;
  const frameHeight = Math.round(frameWidth / preset.aspect);

  // Swap effective aspect when rotated 90/270 deg
  const isRotatedOdd = rotation % 180 !== 0;
  const effW = isRotatedOdd ? natural.h : natural.w;
  const effH = isRotatedOdd ? natural.w : natural.h;

  // Base scale so image always covers the crop frame
  const baseScale =
    effW > 0 && effH > 0
      ? Math.max(frameWidth / effW, frameHeight / effH)
      : 1;

  const displayScale = baseScale * zoom;
  const scaledW = effW * displayScale;
  const scaledH = effH * displayScale;
  const maxOffsetX = Math.max(0, (scaledW - frameWidth) / 2);
  const maxOffsetY = Math.max(0, (scaledH - frameHeight) / 2);

  // Re-clamp offset whenever zoom, rotation, or aspect ratio changes
  useEffect(() => {
    setOffset((prev) => ({
      x: clamp(prev.x, -maxOffsetX, maxOffsetX),
      y: clamp(prev.y, -maxOffsetY, maxOffsetY),
    }));
  }, [maxOffsetX, maxOffsetY]);

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    };
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    const dx = e.clientX - dragStartRef.current.x;
    const dy = e.clientY - dragStartRef.current.y;
    setOffset({
      x: clamp(dragStartRef.current.ox + dx, -maxOffsetX, maxOffsetX),
      y: clamp(dragStartRef.current.oy + dy, -maxOffsetY, maxOffsetY),
    });
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setDragging(false);
  }

  function handleExport() {
    const img = imgRef.current;
    if (!img || natural.w === 0 || natural.h === 0) return;

    setExporting(true);
    try {
      const outW =
        preset.aspect >= 1
          ? maxSize
          : Math.round(maxSize * preset.aspect);
      const outH =
        preset.aspect >= 1
          ? Math.round(maxSize / preset.aspect)
          : maxSize;

      const scaleFactor = outW / frameWidth;

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // White fallback background for transparent PNGs
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);

      ctx.save();
      ctx.translate(outW / 2 + offset.x * scaleFactor, outH / 2 + offset.y * scaleFactor);
      ctx.rotate((rotation * Math.PI) / 180);
      const drawScale = displayScale * scaleFactor;
      ctx.drawImage(
        img,
        -(natural.w * drawScale) / 2,
        -(natural.h * drawScale) / 2,
        natural.w * drawScale,
        natural.h * drawScale
      );
      ctx.restore();

      // Iteratively compress to fit safely within Firestore size cap
      let quality = 0.84;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > maxChars && quality > 0.35) {
        quality -= 0.08;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }

      if (dataUrl.length > maxChars) {
        const shrinkCanvas = document.createElement('canvas');
        shrinkCanvas.width = Math.round(outW * 0.72);
        shrinkCanvas.height = Math.round(outH * 0.72);
        const sctx = shrinkCanvas.getContext('2d');
        if (sctx) {
          sctx.fillStyle = '#ffffff';
          sctx.fillRect(0, 0, shrinkCanvas.width, shrinkCanvas.height);
          sctx.drawImage(canvas, 0, 0, shrinkCanvas.width, shrinkCanvas.height);
          dataUrl = shrinkCanvas.toDataURL('image/jpeg', 0.66);
        }
      }

      onConfirm(dataUrl);
    } finally {
      setExporting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4 overflow-hidden"
      role="dialog"
      aria-modal="true"
    >
      <div
        className="animate-sheet-up w-full max-w-full min-w-0 sm:max-w-md rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131E1C] border border-slate-200 dark:border-[#243734] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-[#223330]">
          <div className="flex items-center gap-2 min-w-0">
            <ModalBackButton onClick={onCancel} />
            <Crop className="w-4 h-4 text-teal-700 dark:text-teal-300 shrink-0" />
            <h3 className="text-sm sm:text-base font-bold truncate">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="বন্ধ করুন"
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full hover:bg-slate-100 dark:hover:bg-[#1C2B28]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {/* Aspect Ratio Switcher */}
          {allowAspectSwitch && (
            <div className="flex items-center justify-center gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPresetId(p.id);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold border transition-all ${
                    presetId === p.id
                      ? 'bg-teal-700 text-white border-teal-700 shadow-sm'
                      : 'border-slate-200 dark:border-[#2B403C] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1C2B28]'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          )}

          {/* Interactive Crop Viewport */}
          <div className="flex flex-col items-center justify-center gap-2">
            <div
              ref={frameRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{ width: frameWidth, height: frameHeight }}
              className={`relative overflow-hidden bg-slate-900 border-2 border-teal-600 shadow-inner select-none touch-none cursor-grab active:cursor-grabbing ${
                preset.round ? 'rounded-full' : 'rounded-2xl'
              }`}
            >
              <img
                ref={imgRef}
                src={src}
                alt="ক্রপ প্রিভিউ"
                draggable={false}
                onLoad={(e) => {
                  const el = e.currentTarget;
                  setNatural({ w: el.naturalWidth, h: el.naturalHeight });
                }}
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: natural.w * displayScale || 'auto',
                  height: natural.h * displayScale || 'auto',
                  maxWidth: 'none',
                  maxHeight: 'none',
                  transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) rotate(${rotation}deg)`,
                  transformOrigin: 'center center',
                }}
              />
              {/* Rule-of-thirds overlay */}
              <div className="absolute inset-0 pointer-events-none opacity-35">
                <div className="w-full h-1/3 border-b border-white/60" />
                <div className="w-full h-1/3 border-b border-white/60" />
                <div className="absolute inset-y-0 left-1/3 border-r border-white/60" />
                <div className="absolute inset-y-0 left-2/3 border-r border-white/60" />
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              ছবি টেনে (Drag) সঠিক অবস্থানে আনুন এবং জুম করুন
            </p>
          </div>

          {/* Zoom & Rotate Controls */}
          <div className="space-y-3 bg-slate-50 dark:bg-[#0F1817] rounded-2xl p-3.5 border border-slate-200 dark:border-[#223330]">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                aria-label="জুম কমান"
                onClick={() => setZoom((z) => clamp(Number((z - 0.15).toFixed(2)), 1, 3))}
                className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] flex items-center justify-center"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.02}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="flex-1 accent-teal-700"
              />
              <button
                type="button"
                aria-label="জুম বাড়ান"
                onClick={() => setZoom((z) => clamp(Number((z + 0.15).toFixed(2)), 1, 3))}
                className="min-h-[34px] min-w-[34px] rounded-lg border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] flex items-center justify-center"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <span className="text-xs font-bold tabular-nums w-10 text-right">
                {toBengaliDigits(zoom.toFixed(1))}x
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCw className="w-3.5 h-3.5" />
                ৯০° ঘোরান
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1.1);
                  setRotation(0);
                  setOffset({ x: 0, y: 0 });
                }}
                className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#131E1C] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                রিসেট
              </button>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[42px] px-4 rounded-xl border border-slate-300 dark:border-[#2B403C] text-sm font-semibold"
            >
              বাতিল
            </button>
            <button
              type="button"
              disabled={exporting || natural.w === 0}
              onClick={handleExport}
              className="min-h-[42px] px-5 rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-60 text-white text-sm font-bold inline-flex items-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              {exporting ? 'প্রসেস হচ্ছে...' : 'ক্রপ ও সেভ করুন'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
