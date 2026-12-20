import type { DiagramTemplateId } from '../types';

export interface DiagramTemplateOption {
  id: DiagramTemplateId;
  label: string;
  shortDesc: string;
  defaultCaption: string;
}

export const DIAGRAM_TEMPLATE_OPTIONS: DiagramTemplateOption[] = [
  {
    id: 'right_triangle',
    label: 'সমকোণী ত্রিভুজ',
    shortDesc: 'ত্রিকোণমিতি ও পিথাগোরাস',
    defaultCaption: 'চিত্র: সমকোণী ত্রিভুজ ABC (∠B = ৯০°)',
  },
  {
    id: 'circle_chord',
    label: 'বৃত্ত ও জ্যা',
    shortDesc: 'জ্যামিতি ও বৃত্ত উপপাদ্য',
    defaultCaption: 'চিত্র: O কেন্দ্রবিশিষ্ট বৃত্তে AB একটি জ্যা',
  },
  {
    id: 'rectangle_diagonal',
    label: 'আয়তক্ষেত্র ও কর্ণ',
    shortDesc: 'পরিমিতি ও ক্ষেত্রফল',
    defaultCaption: 'চিত্র: ABCD একটি আয়তক্ষেত্র ও কর্ণ AC',
  },
  {
    id: 'equilateral_triangle',
    label: 'সমবাহু ত্রিভুজ ও উচ্চতা',
    shortDesc: 'জ্যামিতি ও পরিমিতি',
    defaultCaption: 'চিত্র: সমবাহু ত্রিভুজ PQR',
  },
  {
    id: 'electric_circuit',
    label: 'বৈদ্যুতিক বর্তনী',
    shortDesc: 'পদার্থবিজ্ঞান (চল তড়িৎ)',
    defaultCaption: 'চিত্র: রোধ ও ব্যাটারিসহ সরল বর্তনী',
  },
  {
    id: 'ray_diagram',
    label: 'রশ্মিচিত্র (দর্পণ)',
    shortDesc: 'আলোর প্রতিফলন',
    defaultCaption: 'চিত্র: অবতল দর্পণে আলোকরশ্মির প্রতিফলন',
  },
  {
    id: 'coordinate_graph',
    label: 'লেখচিত্র / স্থানাঙ্ক',
    shortDesc: 'গতিবিদ্যা ও বীজগণিত',
    defaultCaption: 'চিত্র: X-Y সমতলে সরলরেখার লেখচিত্র',
  },
  {
    id: 'bar_chart',
    label: 'স্তম্ভ লেখ (বার চার্ট)',
    shortDesc: 'পরিসংখ্যান ও তথ্য',
    defaultCaption: 'চিত্র: শ্রেণিভিত্তিক ফলাফলের স্তম্ভ লেখ',
  },
  {
    id: 'plant_cell',
    label: 'উদ্ভিদ কোষ (সরল)',
    shortDesc: 'জীববিজ্ঞান',
    defaultCaption: 'চিত্র: একটি আদর্শ উদ্ভিদ কোষের সরল গঠন',
  },
];

export function buildDiagramSvgString(templateId: DiagramTemplateId): string {
  const wrap = (inner: string, viewBox = '0 0 260 135') =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="260" height="135" fill="none" stroke="#111111" stroke-linecap="round" stroke-linejoin="round" font-family="Noto Sans Bengali, Hind Siliguri, sans-serif">${inner}</svg>`;

  switch (templateId) {
    case 'right_triangle':
      return wrap(`
        <polygon points="48,22 48,108 202,108" stroke-width="1.8" fill="#ffffff"/>
        <rect x="48" y="94" width="14" height="14" stroke-width="1.2"/>
        <path d="M174,108 A28,28 0 0,0 180,95" stroke-width="1.2"/>
        <text x="36" y="24" font-size="13" fill="#111111" stroke="none" font-weight="bold">A</text>
        <text x="34" y="114" font-size="13" fill="#111111" stroke="none" font-weight="bold">B</text>
        <text x="208" y="114" font-size="13" fill="#111111" stroke="none" font-weight="bold">C</text>
        <text x="16" y="69" font-size="11" fill="#111111" stroke="none">লম্ব</text>
        <text x="114" y="126" font-size="11" fill="#111111" stroke="none">ভূমি (BC)</text>
        <text x="128" y="57" font-size="11" fill="#111111" stroke="none">অতিভুজ</text>
        <text x="158" y="102" font-size="12" fill="#111111" stroke="none">θ</text>
      `);

    case 'circle_chord':
      return wrap(`
        <circle cx="130" cy="66" r="50" stroke-width="1.8" fill="#ffffff"/>
        <circle cx="130" cy="66" r="2.6" fill="#111111" stroke="none"/>
        <line x1="90" y1="95" x2="170" y2="95" stroke-width="1.8"/>
        <line x1="130" y1="66" x2="130" y2="95" stroke-width="1.2" stroke-dasharray="4 3"/>
        <line x1="130" y1="66" x2="90" y2="95" stroke-width="1.2"/>
        <line x1="130" y1="66" x2="170" y2="95" stroke-width="1.2"/>
        <rect x="130" y="87" width="8" height="8" stroke-width="1"/>
        <text x="126" y="59" font-size="12" fill="#111111" stroke="none" font-weight="bold">O</text>
        <text x="77" y="103" font-size="12" fill="#111111" stroke="none" font-weight="bold">A</text>
        <text x="174" y="103" font-size="12" fill="#111111" stroke="none" font-weight="bold">B</text>
        <text x="125" y="110" font-size="11" fill="#111111" stroke="none" font-weight="bold">M</text>
        <text x="98" y="79" font-size="10.5" fill="#111111" stroke="none">r</text>
      `);

    case 'rectangle_diagonal':
      return wrap(`
        <rect x="44" y="26" width="172" height="82" stroke-width="1.8" fill="#ffffff"/>
        <line x1="44" y1="108" x2="216" y2="26" stroke-width="1.3" stroke-dasharray="5 3"/>
        <rect x="44" y="96" width="12" height="12" stroke-width="1"/>
        <text x="31" y="28" font-size="12" fill="#111111" stroke="none" font-weight="bold">D</text>
        <text x="221" y="28" font-size="12" fill="#111111" stroke="none" font-weight="bold">C</text>
        <text x="31" y="113" font-size="12" fill="#111111" stroke="none" font-weight="bold">A</text>
        <text x="221" y="113" font-size="12" fill="#111111" stroke="none" font-weight="bold">B</text>
        <text x="112" y="126" font-size="11" fill="#111111" stroke="none">দৈর্ঘ্য (l)</text>
        <text x="10" y="71" font-size="11" fill="#111111" stroke="none">প্রস্থ</text>
        <text x="118" y="61" font-size="11" fill="#111111" stroke="none">কর্ণ (d)</text>
      `);

    case 'equilateral_triangle':
      return wrap(`
        <polygon points="130,18 60,112 200,112" stroke-width="1.8" fill="#ffffff"/>
        <line x1="130" y1="18" x2="130" y2="112" stroke-width="1.2" stroke-dasharray="4 3"/>
        <rect x="130" y="102" width="10" height="10" stroke-width="1"/>
        <text x="125" y="14" font-size="12" fill="#111111" stroke="none" font-weight="bold">P</text>
        <text x="46" y="117" font-size="12" fill="#111111" stroke="none" font-weight="bold">Q</text>
        <text x="205" y="117" font-size="12" fill="#111111" stroke="none" font-weight="bold">R</text>
        <text x="125" y="127" font-size="11" fill="#111111" stroke="none" font-weight="bold">S</text>
        <text x="80" y="67" font-size="11" fill="#111111" stroke="none">a</text>
        <text x="172" y="67" font-size="11" fill="#111111" stroke="none">a</text>
        <text x="135" y="72" font-size="11" fill="#111111" stroke="none">h</text>
      `);

    case 'electric_circuit':
      return wrap(`
        <rect x="44" y="28" width="172" height="78" stroke-width="1.6" fill="none"/>
        <!-- Resistor R1 on top -->
        <rect x="96" y="19" width="68" height="18" fill="#ffffff" stroke-width="1.6"/>
        <text x="121" y="14" font-size="11" fill="#111111" stroke="none" font-weight="bold">R₁</text>
        <text x="115" y="32" font-size="10.5" fill="#111111" stroke="none">রোধ</text>
        <!-- Battery on bottom -->
        <rect x="114" y="96" width="32" height="20" fill="#ffffff" stroke="none"/>
        <line x1="122" y1="94" x2="122" y2="118" stroke-width="2.2"/>
        <line x1="136" y1="99" x2="136" y2="113" stroke-width="1.4"/>
        <text x="110" y="92" font-size="11" fill="#111111" stroke="none" font-weight="bold">+</text>
        <text x="139" y="92" font-size="12" fill="#111111" stroke="none" font-weight="bold">−</text>
        <text x="112" y="129" font-size="11" fill="#111111" stroke="none">ব্যাটারি (V)</text>
        <!-- Ammeter on right -->
        <circle cx="216" cy="67" r="13" fill="#ffffff" stroke-width="1.6"/>
        <text x="211" y="71" font-size="12" fill="#111111" stroke="none" font-weight="bold">A</text>
        <!-- Current arrow -->
        <line x1="60" y1="28" x2="82" y2="28" stroke-width="1.8"/>
        <polygon points="84,28 77,24 77,32" fill="#111111" stroke="none"/>
        <text x="64" y="21" font-size="11" fill="#111111" stroke="none">I</text>
      `);

    case 'ray_diagram':
      return wrap(`
        <!-- Principal axis -->
        <line x1="20" y1="68" x2="232" y2="68" stroke-width="1.2" stroke-dasharray="4 3"/>
        <!-- Concave mirror -->
        <path d="M210,16 Q226,68 210,120" stroke-width="2.2" fill="none"/>
        <!-- Hatch marks -->
        <path d="M213,22 L219,18 M216,38 L222,34 M218,54 L224,50 M218,82 L224,78 M216,98 L222,94 M213,114 L219,110" stroke-width="1"/>
        <!-- Object arrow -->
        <line x1="78" y1="68" x2="78" y2="34" stroke-width="2"/>
        <polygon points="78,30 74,38 82,38" fill="#111111" stroke="none"/>
        <!-- Parallel ray -->
        <line x1="78" y1="34" x2="214" y2="34" stroke-width="1.2"/>
        <polygon points="150,34 143,31 143,37" fill="#111111" stroke="none"/>
        <!-- Reflected ray through F -->
        <line x1="214" y1="34" x2="112" y2="104" stroke-width="1.2"/>
        <!-- Points -->
        <circle cx="164" cy="68" r="2.2" fill="#111111" stroke="none"/>
        <circle cx="118" cy="68" r="2.2" fill="#111111" stroke="none"/>
        <circle cx="218" cy="68" r="2.2" fill="#111111" stroke="none"/>
        <text x="160" y="83" font-size="11" fill="#111111" stroke="none" font-weight="bold">F</text>
        <text x="113" y="83" font-size="11" fill="#111111" stroke="none" font-weight="bold">C</text>
        <text x="223" y="64" font-size="11" fill="#111111" stroke="none" font-weight="bold">P</text>
        <text x="56" y="54" font-size="10.5" fill="#111111" stroke="none">বস্তু</text>
      `);

    case 'coordinate_graph':
      return wrap(`
        <!-- Axes -->
        <line x1="36" y1="108" x2="232" y2="108" stroke-width="1.6"/>
        <polygon points="236,108 228,104 228,112" fill="#111111" stroke="none"/>
        <line x1="52" y1="120" x2="52" y2="16" stroke-width="1.6"/>
        <polygon points="52,12 48,20 56,20" fill="#111111" stroke="none"/>
        <!-- Light grid -->
        <path d="M92,108 L92,24 M132,108 L132,24 M172,108 L172,24 M212,108 L212,24 M52,82 L222,82 M52,56 L222,56 M52,30 L222,30" stroke="#cbd5e1" stroke-width="0.8"/>
        <!-- Straight line graph -->
        <line x1="52" y1="108" x2="206" y2="26" stroke-width="2"/>
        <circle cx="132" cy="65" r="2.8" fill="#111111" stroke="none"/>
        <circle cx="172" cy="44" r="2.8" fill="#111111" stroke="none"/>
        <text x="235" y="121" font-size="11" fill="#111111" stroke="none" font-weight="bold">X</text>
        <text x="38" y="20" font-size="11" fill="#111111" stroke="none" font-weight="bold">Y</text>
        <text x="39" y="121" font-size="11" fill="#111111" stroke="none" font-weight="bold">O</text>
        <text x="115" y="123" font-size="10.5" fill="#111111" stroke="none">সময় (t)</text>
        <text x="12" y="68" font-size="10.5" fill="#111111" stroke="none">বেগ</text>
      `);

    case 'bar_chart':
      return wrap(`
        <line x1="42" y1="108" x2="232" y2="108" stroke-width="1.6"/>
        <line x1="42" y1="108" x2="42" y2="16" stroke-width="1.6"/>
        <rect x="58" y="66" width="26" height="42" fill="#e2e8f0" stroke-width="1.4"/>
        <rect x="98" y="38" width="26" height="70" fill="#cbd5e1" stroke-width="1.4"/>
        <rect x="138" y="52" width="26" height="56" fill="#e2e8f0" stroke-width="1.4"/>
        <rect x="178" y="28" width="26" height="80" fill="#cbd5e1" stroke-width="1.4"/>
        <text x="64" y="122" font-size="10.5" fill="#111111" stroke="none">ক</text>
        <text x="104" y="122" font-size="10.5" fill="#111111" stroke="none">খ</text>
        <text x="144" y="122" font-size="10.5" fill="#111111" stroke="none">গ</text>
        <text x="184" y="122" font-size="10.5" fill="#111111" stroke="none">ঘ</text>
        <text x="63" y="61" font-size="10" fill="#111111" stroke="none">৪০</text>
        <text x="103" y="33" font-size="10" fill="#111111" stroke="none">৭০</text>
        <text x="143" y="47" font-size="10" fill="#111111" stroke="none">৫৫</text>
        <text x="183" y="23" font-size="10" fill="#111111" stroke="none">৮০</text>
      `);

    case 'plant_cell':
    default:
      return wrap(`
        <!-- Cell wall -->
        <polygon points="56,22 204,22 224,68 204,114 56,114 36,68" stroke-width="2.2" fill="#ffffff"/>
        <!-- Plasma membrane -->
        <polygon points="62,30 198,30 214,68 198,106 62,106 46,68" stroke-width="1.1" fill="none" stroke-dasharray="3 2"/>
        <!-- Large central vacuole -->
        <ellipse cx="148" cy="68" rx="46" ry="26" stroke-width="1.3" fill="#f8fafc"/>
        <!-- Nucleus -->
        <circle cx="80" cy="60" r="16" stroke-width="1.5" fill="#e2e8f0"/>
        <circle cx="80" cy="60" r="5" fill="#111111" stroke="none"/>
        <!-- Chloroplasts -->
        <ellipse cx="86" cy="92" rx="10" ry="5" stroke-width="1.2" fill="#cbd5e1"/>
        <ellipse cx="192" cy="44" rx="9" ry="4.5" stroke-width="1.2" fill="#cbd5e1"/>
        <ellipse cx="100" cy="39" rx="9" ry="4.5" stroke-width="1.2" fill="#cbd5e1"/>
        <!-- Labels -->
        <text x="128" y="72" font-size="10" fill="#111111" stroke="none">কোষ গহ্বর</text>
        <text x="64" y="84" font-size="9.5" fill="#111111" stroke="none">নিউক্লিয়াস</text>
        <text x="108" y="128" font-size="10" fill="#111111" stroke="none">কোষ প্রাচীর</text>
      `);
  }
}

export async function renderDiagramToPngBytes(
  templateId?: DiagramTemplateId,
  customDataUrl?: string
): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  if (typeof window === 'undefined') return null;

  let srcUrl = '';
  let revoke = false;

  if (customDataUrl && customDataUrl.startsWith('data:image/')) {
    srcUrl = customDataUrl;
  } else if (templateId && templateId !== 'custom') {
    const svgStr = buildDiagramSvgString(templateId);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    srcUrl = URL.createObjectURL(blob);
    revoke = true;
  } else {
    return null;
  }

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = srcUrl;
    });

    const targetW = Math.max(260, Math.min(img.naturalWidth || 260, 680));
    const scale = targetW / (img.naturalWidth || 260);
    const targetH = Math.round((img.naturalHeight || 135) * scale);

    const canvas = document.createElement('canvas');
    canvas.width = targetW * 2;
    canvas.height = targetH * 2;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) return null;
    const buf = await pngBlob.arrayBuffer();
    return {
      data: new Uint8Array(buf),
      width: Math.min(targetW, 300),
      height: Math.round((Math.min(targetW, 300) / targetW) * targetH),
    };
  } catch {
    return null;
  } finally {
    if (revoke) URL.revokeObjectURL(srcUrl);
  }
}

export function DiagramArtwork({
  templateId,
  customDataUrl,
  caption,
  compact = false,
}: {
  templateId?: DiagramTemplateId;
  customDataUrl?: string;
  caption?: string;
  compact?: boolean;
}) {
  if (!customDataUrl && (!templateId || templateId === 'custom')) return null;

  return (
    <figure className={`my-1.5 flex flex-col items-center justify-center ${compact ? 'max-w-[200px]' : 'max-w-[260px]'} mx-auto`}>
      <div className="w-full border border-neutral-400/80 bg-white px-2 py-1 flex items-center justify-center rounded-[2px]">
        {customDataUrl ? (
          <img
            src={customDataUrl}
            alt={caption || 'প্রশ্নচিত্র'}
            className="max-h-[120px] w-auto object-contain"
          />
        ) : (
          <img
            src={`data:image/svg+xml;utf8,${encodeURIComponent(buildDiagramSvgString(templateId!))}`}
            alt={caption || 'প্রশ্নচিত্র'}
            className={`${compact ? 'max-h-[96px]' : 'max-h-[122px]'} w-auto object-contain`}
          />
        )}
      </div>
      {caption && (
        <figcaption className="mt-0.5 text-[0.82em] font-semibold text-neutral-800 text-center">
          {caption}
        </figcaption>
      )}
    </figure>
  );
}
