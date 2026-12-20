import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Link2,
  Map as MapIcon,
  MapPin,
  RotateCcw,
} from 'lucide-react';
import { toBengaliDigits } from '../types';

export interface LatLng {
  lat: number;
  lng: number;
}

// Accurate coordinates for Rajshahi city areas
export const RAJSHAHI_AREA_COORDS: Record<string, LatLng> = {
  'সাহেব বাজার': { lat: 24.3646, lng: 88.6001 },
  'তালাইমারী': { lat: 24.3612, lng: 88.6253 },
  'লক্ষ্মীপুর': { lat: 24.3746, lng: 88.5877 },
  'উপশহর': { lat: 24.3792, lng: 88.6033 },
  'বিনোদপুর': { lat: 24.3627, lng: 88.6416 },
  'কাজলা': { lat: 24.3617, lng: 88.6311 },
  'মতিহার': { lat: 24.3685, lng: 88.6378 },
  'বোয়ালিয়া': { lat: 24.3665, lng: 88.6048 },
  'বর্ণালী মোড়': { lat: 24.3702, lng: 88.5973 },
  'সোনাদীঘি': { lat: 24.3679, lng: 88.5955 },
  'আলুপট্টি': { lat: 24.3636, lng: 88.6096 },
  'নিউ মার্কেট': { lat: 24.3717, lng: 88.6042 },
  'শালবাগান': { lat: 24.3821, lng: 88.6050 },
  'ভদ্রা': { lat: 24.3684, lng: 88.6172 },
};

// Bounding box covering Rajshahi metropolitan area
const BOUNDS = {
  minLat: 24.350,
  maxLat: 24.395,
  minLng: 88.575,
  maxLng: 88.655,
};

function clamp(val: number, min: number, max: number) {
  return Math.max(min, Math.min(max, val));
}

function latLngToPct(lat: number, lng: number) {
  const x = ((lng - BOUNDS.minLng) / (BOUNDS.maxLng - BOUNDS.minLng)) * 100;
  const y = ((BOUNDS.maxLat - lat) / (BOUNDS.maxLat - BOUNDS.minLat)) * 100;
  return {
    x: clamp(x, 3, 97),
    y: clamp(y, 4, 96),
  };
}

function pctToLatLng(xPct: number, yPct: number): LatLng {
  const lng = BOUNDS.minLng + (clamp(xPct, 0, 100) / 100) * (BOUNDS.maxLng - BOUNDS.minLng);
  const lat = BOUNDS.maxLat - (clamp(yPct, 0, 100) / 100) * (BOUNDS.maxLat - BOUNDS.minLat);
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export function extractLatLngFromMapUrl(raw: string): LatLng | null {
  if (!raw) return null;
  const text = raw.trim();

  const patterns = [
    /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /[?&]q=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /[?&]query=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /[?&]ll=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
    /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/,
    /^(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)$/,
  ];

  for (const re of patterns) {
    const match = text.match(re);
    if (match) {
      const lat = Number(match[1]);
      const lng = Number(match[2]);
      if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) {
        return { lat: Number(lat.toFixed(6)), lng: Number(lng.toFixed(6)) };
      }
    }
  }
  return null;
}

export function buildGoogleMapsPinUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`;
}

interface Props {
  area: string;
  mapUrl: string;
  onApplyMapUrl: (url: string) => void;
}

export function MapPinHelper({ area, mapUrl, onApplyMapUrl }: Props) {
  const initialCoord =
    extractLatLngFromMapUrl(mapUrl) ||
    RAJSHAHI_AREA_COORDS[area] ||
    RAJSHAHI_AREA_COORDS['সাহেব বাজার'];

  const [coord, setCoord] = useState<LatLng>(initialCoord);
  const [viewMode, setViewMode] = useState<'grid' | 'osm'>('grid');
  const [isDragging, setIsDragging] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('');
  const [hasCustomPin, setHasCustomPin] = useState(() => Boolean(extractLatLngFromMapUrl(mapUrl)));
  const boardRef = useRef<HTMLDivElement | null>(null);

  // Sync pin when user pastes a coordinate URL into the mapUrl input
  useEffect(() => {
    const parsed = extractLatLngFromMapUrl(mapUrl);
    if (parsed) {
      setCoord(parsed);
      setHasCustomPin(true);
    }
  }, [mapUrl]);

  // Snap to selected area when user changes area dropdown (unless already manually pinned)
  useEffect(() => {
    if (hasCustomPin) return;
    const preset = RAJSHAHI_AREA_COORDS[area];
    if (preset) setCoord(preset);
  }, [area, hasCustomPin]);

  const pinPct = useMemo(() => latLngToPct(coord.lat, coord.lng), [coord.lat, coord.lng]);

  const osmEmbedUrl = useMemo(() => {
    const deltaLat = 0.0065;
    const deltaLng = 0.011;
    const left = (coord.lng - deltaLng).toFixed(6);
    const bottom = (coord.lat - deltaLat).toFixed(6);
    const right = (coord.lng + deltaLng).toFixed(6);
    const top = (coord.lat + deltaLat).toFixed(6);
    return `https://www.openstreetmap.org/export/embed.html?bbox=${left}%2C${bottom}%2C${right}%2C${top}&layer=mapnik&marker=${coord.lat.toFixed(6)}%2C${coord.lng.toFixed(6)}`;
  }, [coord.lat, coord.lng]);

  const generatedUrl = buildGoogleMapsPinUrl(coord.lat, coord.lng);

  function updateFromPointer(clientX: number, clientY: number) {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const xPct = ((clientX - rect.left) / rect.width) * 100;
    const yPct = ((clientY - rect.top) / rect.height) * 100;
    const next = pctToLatLng(xPct, yPct);
    setCoord(next);
    setHasCustomPin(true);
    setGpsStatus('');
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    updateFromPointer(e.clientX, e.clientY);
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    updateFromPointer(e.clientX, e.clientY);
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!isDragging) return;
    e.currentTarget.releasePointerCapture(e.pointerId);
    setIsDragging(false);
  }

  function handleUseGps() {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('এই ডিভাইসে GPS সাপোর্ট নেই।');
      return;
    }
    setGpsStatus('অবস্থান খোঁজা হচ্ছে...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        };
        setCoord(next);
        setHasCustomPin(true);
        onApplyMapUrl(buildGoogleMapsPinUrl(next.lat, next.lng));
        setGpsStatus('GPS অবস্থান ও গুগল ম্যাপ লিংক বসানো হয়েছে!');
      },
      () => {
        setGpsStatus('GPS অনুমতি পাওয়া যায়নি। ম্যাপে ক্লিক করে পিন বসান।');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function handleSnapArea(areaName: string) {
    const preset = RAJSHAHI_AREA_COORDS[areaName];
    if (!preset) return;
    setCoord(preset);
    setHasCustomPin(true);
    setGpsStatus(`${areaName} পিন সেট করা হয়েছে।`);
  }

  function handleApplyPin() {
    onApplyMapUrl(generatedUrl);
    setGpsStatus('পিন থেকে গুগল ম্যাপ লিংক যুক্ত হয়েছে!');
  }

  const keyLandmarks = [
    'সাহেব বাজার',
    'লক্ষ্মীপুর',
    'উপশহর',
    'ভদ্রা',
    'তালাইমারী',
    'কাজলা',
    'বিনোদপুর',
  ];

  return (
    <div className="rounded-2xl border border-teal-200 dark:border-teal-900/60 bg-teal-50/45 dark:bg-[#0D1A18] p-3.5 space-y-3">
      {/* Header & View Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-teal-900 dark:text-teal-200">
          <MapPin className="w-4 h-4 text-rose-600 dark:text-rose-400" />
          <span>ইন্টারেক্টিভ পিন ও লোকেশন হেল্পার (রাজশাহী)</span>
        </div>
        <div className="inline-flex rounded-xl bg-white dark:bg-[#131E1C] p-0.5 border border-slate-200 dark:border-[#243734]">
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold transition-all ${
              viewMode === 'grid'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1C2B28]'
            }`}
          >
            পিন গ্রিড
          </button>
          <button
            type="button"
            onClick={() => setViewMode('osm')}
            className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 transition-all ${
              viewMode === 'osm'
                ? 'bg-teal-700 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#1C2B28]'
            }`}
          >
            <MapIcon className="w-3 h-3" />
            লাইভ ম্যাপ
          </button>
        </div>
      </div>

      {/* Interactive Pin Map Canvas / OSM Live Map */}
      {viewMode === 'grid' ? (
        <div
          ref={boardRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          role="application"
          aria-label="রাজশাহী ম্যাপ পিন নির্বাচক"
          className="relative h-48 sm:h-52 w-full rounded-2xl overflow-hidden border border-teal-300/70 dark:border-teal-800/70 bg-gradient-to-br from-[#EAF5F1] via-[#F2F7F4] to-[#E1EFEA] dark:from-[#10221F] dark:via-[#122522] dark:to-[#0C1917] cursor-crosshair select-none touch-none shadow-inner"
        >
          {/* SVG Coordinate Grid, Roads & Padma River Contour */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="absolute inset-0 w-full h-full pointer-events-none"
          >
            {/* Subtle grid lines */}
            {[20, 40, 60, 80].map((v) => (
              <g key={v} stroke="currentColor" strokeOpacity="0.09" strokeWidth="0.35">
                <line x1={v} y1={0} x2={v} y2={100} className="text-teal-900 dark:text-teal-200" />
                <line x1={0} y1={v} x2={100} y2={v} className="text-teal-900 dark:text-teal-200" />
              </g>
            ))}

            {/* Padma River along southern edge */}
            <path
              d="M 0 82 Q 25 76, 52 84 T 100 80 L 100 100 L 0 100 Z"
              className="fill-sky-300/45 dark:fill-sky-700/35"
            />
            <text
              x="50"
              y="94"
              textAnchor="middle"
              fontSize="3.4"
              className="fill-sky-800/70 dark:fill-sky-200/65 font-semibold"
            >
              পদ্মা নদী
            </text>

            {/* Primary Rajshahi East-West Road (Lakshmipur - Saheb Bazar - Talaimari - Binodpur) */}
            <path
              d="M 12 46 Q 32 62, 62 72 T 92 68"
              fill="none"
              strokeWidth="1.2"
              strokeDasharray="2 1.2"
              className="stroke-amber-600/60 dark:stroke-amber-400/50"
            />
            {/* North-South Corridor */}
            <path
              d="M 34 22 L 32 66 M 53 38 L 62 72"
              fill="none"
              strokeWidth="0.9"
              className="stroke-teal-700/35 dark:stroke-teal-300/30"
            />
          </svg>

          {/* Clickable Rajshahi Area Landmarks */}
          {keyLandmarks.map((name) => {
            const p = RAJSHAHI_AREA_COORDS[name];
            if (!p) return null;
            const pos = latLngToPct(p.lat, p.lng);
            const active = area === name;
            return (
              <button
                key={name}
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSnapArea(name);
                }}
                style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded-md text-[9.5px] font-semibold leading-none whitespace-nowrap border transition-all hover:scale-105 ${
                  active
                    ? 'bg-teal-700 text-white border-teal-800 shadow-sm z-10'
                    : 'bg-white/85 dark:bg-[#131E1C]/85 text-slate-700 dark:text-slate-200 border-slate-300/80 dark:border-[#2B403C]'
                }`}
              >
                {name}
              </button>
            );
          })}

          {/* Draggable / Active Pin Marker */}
          <div
            style={{ left: `${pinPct.x}%`, top: `${pinPct.y}%` }}
            className="absolute -translate-x-1/2 -translate-y-full pointer-events-none z-20 transition-transform duration-100"
          >
            <div className="relative flex flex-col items-center">
              <div className="w-8 h-8 rounded-full bg-rose-600 text-white shadow-lg ring-3 ring-white dark:ring-[#0D1A18] flex items-center justify-center">
                <MapPin className="w-4 h-4 fill-white/25" />
              </div>
              <div className="w-2.5 h-1 rounded-full bg-black/30 blur-[1px] -mt-0.5" />
            </div>
          </div>

          <span className="absolute top-2 left-2.5 text-[10px] font-medium px-2 py-0.5 rounded-md bg-white/85 dark:bg-[#0E1715]/85 text-slate-600 dark:text-slate-300 pointer-events-none">
            ক্লিক বা ড্র্যাগ করে সঠিক পিন বসান
          </span>
        </div>
      ) : (
        <div className="relative h-52 w-full rounded-2xl overflow-hidden border border-teal-300/70 dark:border-teal-800/70 bg-slate-100 dark:bg-[#131E1C]">
          <iframe
            title="OpenStreetMap পিন প্রিভিউ"
            src={osmEmbedUrl}
            className="w-full h-full border-0"
            loading="lazy"
          />
        </div>
      )}

      {/* Exact Coordinate Inputs + Action Buttons */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div>
          <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
            অক্ষাংশ (Latitude)
          </label>
          <input
            type="number"
            step="0.0001"
            value={coord.lat}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) {
                setCoord((prev) => ({ ...prev, lat: v }));
                setHasCustomPin(true);
              }
            }}
            className="w-full min-h-[36px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2.5 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <div>
          <label className="block text-[10px] font-semibold text-slate-600 dark:text-slate-400 mb-0.5">
            দ্রাঘিমাংশ (Longitude)
          </label>
          <input
            type="number"
            step="0.0001"
            value={coord.lng}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (Number.isFinite(v)) {
                setCoord((prev) => ({ ...prev, lng: v }));
                setHasCustomPin(true);
              }
            }}
            className="w-full min-h-[36px] rounded-xl border border-slate-300 dark:border-[#2B403C] bg-white dark:bg-[#0F1817] px-2.5 text-xs tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-600"
          />
        </div>
        <button
          type="button"
          onClick={handleUseGps}
          className="self-end min-h-[36px] px-2.5 rounded-xl border border-teal-300 dark:border-teal-800 bg-white dark:bg-[#131E1C] text-teal-800 dark:text-teal-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 hover:bg-teal-50 dark:hover:bg-teal-950/40"
        >
          <Crosshair className="w-3.5 h-3.5" />
          আমার GPS
        </button>
        <button
          type="button"
          onClick={handleApplyPin}
          className="self-end min-h-[36px] px-2.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center justify-center gap-1"
        >
          <Link2 className="w-3.5 h-3.5" />
          লিংক বসান
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 dark:text-slate-400">
        <span className="tabular-nums">
          বর্তমান পিন: {toBengaliDigits(coord.lat.toFixed(5))}, {toBengaliDigits(coord.lng.toFixed(5))}
          {gpsStatus ? <span className="text-emerald-700 dark:text-emerald-300 font-semibold ml-1.5">· {gpsStatus}</span> : null}
        </span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              const preset = RAJSHAHI_AREA_COORDS[area] || RAJSHAHI_AREA_COORDS['সাহেব বাজার'];
              setCoord(preset);
              setHasCustomPin(false);
              setGpsStatus('');
            }}
            className="inline-flex items-center gap-1 font-medium hover:text-teal-700 dark:hover:text-teal-300"
          >
            <RotateCcw className="w-3 h-3" />
            রিসেট
          </button>
          <a
            href={generatedUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-teal-700 dark:text-teal-300 hover:underline"
          >
            <ExternalLink className="w-3 h-3" />
            Google Map-এ প্রিভিউ
          </a>
        </div>
      </div>
    </div>
  );
}
