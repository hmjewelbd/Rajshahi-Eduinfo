import type { AdmissionCircular, AdmissionOverrideDoc } from '../types';
import { sanitizeExternalUrl } from './security';

export interface LiveAdmissionSourceLink {
  url: string;
  title?: string;
}

export interface LiveAdmissionPatch {
  id: string;
  shortCode: string;
  name: string;
  nameEn?: string;
  category: AdmissionCircular['category'];
  session?: string;
  applyStart?: string;
  applyEnd?: string;
  applyWindowLabel: string;
  examDate?: string;
  examDateLabel: string;
  feeLabel: string;
  officialUrl: string;
  officialDomain: string;
  applyUrl?: string;
  portalNote?: string;
  highlights?: string[];
  admitCardNote?: string;
  isRajshahi?: boolean;
}

export interface LiveAdmissionCachePayload {
  items: LiveAdmissionPatch[];
  sources: LiveAdmissionSourceLink[];
  syncedAt: string;
}

export const ADMISSION_LIVE_CACHE_KEY = 'reh_live_admissions_v1';

export function loadAdmissionLiveCache(): LiveAdmissionCachePayload | null {
  try {
    const raw = localStorage.getItem(ADMISSION_LIVE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LiveAdmissionCachePayload>;
    if (!Array.isArray(parsed.items) || typeof parsed.syncedAt !== 'string') return null;
    return {
      items: parsed.items,
      sources: Array.isArray(parsed.sources) ? parsed.sources : [],
      syncedAt: parsed.syncedAt,
    };
  } catch {
    return null;
  }
}

export function getAccentForCategory(category: AdmissionCircular['category']): string {
  switch (category) {
    case 'engineering':
      return 'from-slate-800 to-cyan-800';
    case 'medical':
      return 'from-rose-800 to-teal-800';
    case 'rajshahi_school':
      return 'from-emerald-900 to-teal-700';
    case 'madrasa':
      return 'from-green-900 to-emerald-700';
    case 'rajshahi_board':
      return 'from-amber-700 to-orange-700';
    default:
      return 'from-[#0F3D5E] to-[#136F8A]';
  }
}

export function extractSafeDomain(rawUrl: string): { url: string; domain: string } | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  const safeUrl = sanitizeExternalUrl(candidate);
  if (!safeUrl) return null;
  try {
    const parsed = new URL(safeUrl);
    return { url: safeUrl, domain: parsed.hostname.replace(/^www\./i, '') };
  } catch {
    return null;
  }
}

export interface MergedAdmissionCircular extends AdmissionCircular {
  isHidden?: boolean;
  isCustom?: boolean;
  hasAdminEdit?: boolean;
  /** True when admin edited content fields after the most recent live sync (next auto-update will override). */
  adminEditPendingNextSync?: boolean;
  /** True when a live auto-update applied to this item (including while hidden). */
  hasLiveUpdate?: boolean;
}

function applyLivePatch(base: AdmissionCircular, p: LiveAdmissionPatch): AdmissionCircular {
  const safeUrl = sanitizeExternalUrl(p.officialUrl);
  const safeApplyUrl = p.applyUrl ? sanitizeExternalUrl(p.applyUrl) : '';
  return {
    ...base,
    name: p.name || base.name,
    nameEn: p.nameEn || base.nameEn,
    session: p.session || base.session,
    applyStart: p.applyStart || base.applyStart,
    applyEnd: p.applyEnd || base.applyEnd,
    applyWindowLabel: p.applyWindowLabel || base.applyWindowLabel,
    examDate: p.examDate || base.examDate,
    examDateLabel: p.examDateLabel || base.examDateLabel,
    feeLabel: p.feeLabel || base.feeLabel,
    officialUrl: safeUrl || base.officialUrl,
    officialDomain: safeUrl ? p.officialDomain || base.officialDomain : base.officialDomain,
    applyUrl: safeApplyUrl || base.applyUrl || '',
    applyDisabled: base.applyDisabled,
    portalNote: p.portalNote || base.portalNote,
    admitCardNote: p.admitCardNote || base.admitCardNote,
    highlights: p.highlights && p.highlights.length > 0 ? p.highlights : base.highlights,
  };
}

function applyAdminOverride(
  base: AdmissionCircular,
  ov: AdmissionOverrideDoc
): AdmissionCircular {
  const safeUrl = sanitizeExternalUrl(ov.officialUrl);
  const hasExplicitApplyUrl = ov.applyUrl !== undefined;
  const safeApplyUrl = ov.applyUrl ? sanitizeExternalUrl(ov.applyUrl) : '';
  return {
    ...base,
    shortCode: ov.shortCode || base.shortCode,
    name: ov.name || base.name,
    nameEn: ov.nameEn ?? base.nameEn,
    category: ov.category || base.category,
    session: ov.session || base.session,
    applyStart: ov.applyStart !== undefined ? ov.applyStart || undefined : base.applyStart,
    applyEnd: ov.applyEnd !== undefined ? ov.applyEnd || undefined : base.applyEnd,
    applyWindowLabel: ov.applyWindowLabel || base.applyWindowLabel,
    examDate: ov.examDate !== undefined ? ov.examDate || undefined : base.examDate,
    examDateLabel: ov.examDateLabel || base.examDateLabel,
    feeLabel: ov.feeLabel || base.feeLabel,
    officialUrl: safeUrl || base.officialUrl,
    officialDomain: safeUrl ? ov.officialDomain || base.officialDomain : base.officialDomain,
    applyUrl: hasExplicitApplyUrl ? safeApplyUrl : base.applyUrl || '',
    applyDisabled: ov.applyDisabled !== undefined ? Boolean(ov.applyDisabled) : base.applyDisabled,
    portalNote: ov.portalNote !== undefined ? ov.portalNote : base.portalNote,
    admitCardNote:
      ov.admitCardNote !== undefined ? ov.admitCardNote || undefined : base.admitCardNote,
    highlights:
      ov.highlights && ov.highlights.length > 0 ? ov.highlights : base.highlights,
    isRajshahi: ov.isRajshahi !== undefined ? ov.isRajshahi : base.isRajshahi,
    accentColor: ov.accentColor || base.accentColor,
    verifiedYear: ov.session || base.verifiedYear,
  };
}

/**
 * Merges built-in admission portals, Super Admin custom portals, live Google Search auto-updates,
 * and Super Admin edit/hide overrides with these exact invariants:
 *  1. Hidden institutions (`ov.isHidden === true`) ALWAYS remain hidden from regular users,
 *     yet their underlying fields continue receiving live auto-updates silently.
 *  2. Super Admin content edits (`ov.editedAtMs > 0`) take effect immediately while
 *     `ov.editedAtMs >= liveSyncedMs`. When the NEXT auto-update completes (`liveSyncedMs > ov.editedAtMs`)
 *     and includes a patch for that portal, the new live auto-update applies automatically.
 */
export function mergeAdmissionCirculars(
  baseList: AdmissionCircular[],
  livePatches: LiveAdmissionPatch[] = [],
  liveSyncedAt?: string,
  overrides: Record<string, AdmissionOverrideDoc> = {}
): MergedAdmissionCircular[] {
  const liveSyncedMs = liveSyncedAt ? Date.parse(liveSyncedAt) || 0 : 0;
  const patchById = new Map<string, LiveAdmissionPatch>();
  for (const p of livePatches) patchById.set(p.id, p);

  const seenIds = new Set<string>();
  const combined: MergedAdmissionCircular[] = [];

  // 1. Base built-in portals
  for (const b of baseList) {
    seenIds.add(b.id);
    const livePatch = patchById.get(b.id);
    const ov = overrides[b.id];

    // Always apply live auto-update to underlying data (even if hidden!)
    let item: AdmissionCircular = livePatch ? applyLivePatch(b, livePatch) : b;

    const hasAdminEdit = Boolean(ov && ov.editedAtMs > 0);
    const liveIsNewerThanEdit = Boolean(
      livePatch && ov && ov.editedAtMs > 0 && liveSyncedMs > ov.editedAtMs
    );
    const adminEditPendingNextSync = Boolean(hasAdminEdit && !liveIsNewerThanEdit);

    if (ov && adminEditPendingNextSync) {
      item = applyAdminOverride(item, ov);
    }

    combined.push({
      ...item,
      isHidden: Boolean(ov?.isHidden),
      isCustom: false,
      hasAdminEdit,
      adminEditPendingNextSync,
      hasLiveUpdate: Boolean(livePatch),
    });
  }

  // 2. Super Admin custom-added portals (also auto-update on subsequent live syncs if matched)
  for (const ov of Object.values(overrides)) {
    if (!ov.isCustom || seenIds.has(ov.id)) continue;
    seenIds.add(ov.id);
    const safeUrl = sanitizeExternalUrl(ov.officialUrl) || '';
    const baseCustom: AdmissionCircular = {
      id: ov.id,
      shortCode: ov.shortCode,
      name: ov.name,
      nameEn: ov.nameEn || ov.name,
      category: ov.category,
      session: ov.session || '২০২৬–২৭',
      applyStart: ov.applyStart || undefined,
      applyEnd: ov.applyEnd || undefined,
      applyWindowLabel: ov.applyWindowLabel,
      examDate: ov.examDate || undefined,
      examDateLabel: ov.examDateLabel,
      feeLabel: ov.feeLabel,
      officialUrl: safeUrl,
      officialDomain: ov.officialDomain,
      applyUrl: ov.applyUrl ? sanitizeExternalUrl(ov.applyUrl) : '',
      applyDisabled: Boolean(ov.applyDisabled),
      portalNote: ov.portalNote || '',
      admitCardNote: ov.admitCardNote || undefined,
      highlights:
        ov.highlights && ov.highlights.length > 0
          ? ov.highlights
          : ['অফিসিয়াল সার্কুলার দেখে আবেদন করুন'],
      isRajshahi: ov.isRajshahi,
      accentColor: ov.accentColor || getAccentForCategory(ov.category),
      verifiedYear: ov.session || '২০২৬–২৭',
    };

    const livePatch = patchById.get(ov.id);
    const liveIsNewerThanEdit = Boolean(
      livePatch && ov.editedAtMs > 0 && liveSyncedMs > ov.editedAtMs
    );
    const finalItem = livePatch && liveIsNewerThanEdit ? applyLivePatch(baseCustom, livePatch) : baseCustom;

    combined.push({
      ...finalItem,
      isHidden: Boolean(ov.isHidden),
      isCustom: true,
      hasAdminEdit: ov.editedAtMs > 0,
      adminEditPendingNextSync: ov.editedAtMs > 0 && !liveIsNewerThanEdit,
      hasLiveUpdate: Boolean(livePatch),
    });
  }

  // 3. Newly discovered verified live portals
  for (const p of livePatches) {
    if (seenIds.has(p.id)) continue;
    const safeUrl = sanitizeExternalUrl(p.officialUrl);
    if (!safeUrl) continue;
    seenIds.add(p.id);
    const ov = overrides[p.id];

    let item: AdmissionCircular = {
      id: p.id,
      shortCode: p.shortCode,
      name: p.name,
      nameEn: p.nameEn || p.name,
      category: p.category,
      session: p.session || '২০২৬–২৭',
      applyStart: p.applyStart,
      applyEnd: p.applyEnd,
      applyWindowLabel: p.applyWindowLabel,
      examDate: p.examDate,
      examDateLabel: p.examDateLabel,
      feeLabel: p.feeLabel,
      officialUrl: safeUrl,
      officialDomain: p.officialDomain,
      applyUrl: p.applyUrl ? sanitizeExternalUrl(p.applyUrl) : '',
      applyDisabled: false,
      portalNote: p.portalNote || 'অফিসিয়াল পোর্টাল থেকে প্রাপ্ত।',
      highlights: p.highlights || ['অফিসিয়াল সার্কুলার দেখে আবেদন করুন'],
      admitCardNote: p.admitCardNote,
      isRajshahi: p.isRajshahi,
      accentColor: getAccentForCategory(p.category),
      verifiedYear: p.session || '২০২৬–২৭',
    };

    const hasAdminEdit = Boolean(ov && ov.editedAtMs > 0);
    const liveIsNewerThanEdit = Boolean(
      ov && ov.editedAtMs > 0 && liveSyncedMs > ov.editedAtMs
    );
    const adminEditPendingNextSync = Boolean(hasAdminEdit && !liveIsNewerThanEdit);

    if (ov && adminEditPendingNextSync) {
      item = applyAdminOverride(item, ov);
    }

    combined.push({
      ...item,
      isHidden: Boolean(ov?.isHidden),
      isCustom: false,
      hasAdminEdit,
      adminEditPendingNextSync,
      hasLiveUpdate: true,
    });
  }

  return combined;
}
