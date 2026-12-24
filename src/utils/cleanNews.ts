import type { NewsArticle } from '../types';

const NAMED_ENTITY_MAP: Record<string, string> = {
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  ndash: '–',
  mdash: '—',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  hellip: '…',
  bull: '•',
  middot: '·',
  copy: '©',
  reg: '®',
  trade: '™',
  zwnj: '',
  zwj: '',
  lrm: '',
  rlm: '',
};

/**
 * Decodes named, decimal, and hex HTML/XML entities (2 passes to fix double-encoded &amp;nbsp;).
 */
export function decodeHtmlEntitiesDeep(raw: string): string {
  let out = String(raw || '');
  for (let pass = 0; pass < 2; pass++) {
    out = out
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/&([a-zA-Z]+);/g, (match, name) => {
        const key = String(name).toLowerCase();
        return Object.prototype.hasOwnProperty.call(NAMED_ENTITY_MAP, key)
          ? NAMED_ENTITY_MAP[key]
          : match;
      })
      .replace(/&#(\d+);/g, (_m, code) => {
        const n = Number(code);
        if (!Number.isFinite(n) || n === 160 || n < 32) return ' ';
        return String.fromCharCode(n);
      })
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        const n = parseInt(hex, 16);
        if (!Number.isFinite(n) || n === 0xa0 || n < 32) return ' ';
        return String.fromCharCode(n);
      });
  }
  return out;
}

/**
 * Strips HTML tags, entities, stray boilerplate symbols, and normalizes whitespace.
 */
export function stripNewsHtml(raw: string): string {
  return decodeHtmlEntitiesDeep(raw)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function normalizeCmp(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[।,:;!?()[\]{}"'“”‘’—–|/\\\-…\.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTrailingSource(text: string, source: string): string {
  let cleaned = text.trim();
  if (!source) return cleaned;
  const escaped = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  cleaned = cleaned
    .replace(new RegExp(`\\s*(?:—|–|-|\\||সূত্র\\s*:)\\s*${escaped}\\s*।?\\s*$`, 'gi'), '')
    .replace(new RegExp(`\\s*${escaped}\\s*$`, 'gi'), '')
    .trim();
  return cleaned;
}

const GENERIC_BOILERPLATE_RE =
  /^(?:বিস্তারিত\s+মূল\s+প্রতিবেদন|সম্পূর্ণ\s+বিবরণ\s+জানতে|মূল\s+প্রতিবেদনের\s+সম্পূর্ণ|আবেদনের\s+নির্ধারিত\s+সম[য়য়]\s+ও\s+প্রক্রিয়া\s+সম্পর্কিত\s+বিস্তারিত|.*(?:মূল\s+সূত্র\s+লিংকে\s+(?:গিয়ে|গিয়ে|ভিজিট|ক্লিক)|প্রতিবেদনটি\s+দেখার\s+জন্য\s+অনুরোধ|গুরুত্বপূর্ণ\s+তথ্যটি\s+জানানো\s+হয়েছে|গুরুত্বপূর্ণ\s+তথ্যটি\s+জানানো\s+হয়েছে))/i;

/**
 * Cleans an article for pure, readable, repetition-free display even if older Firestore docs contain HTML entities, duplicated headlines, or vague filler.
 */
export function cleanNewsForDisplay(article: NewsArticle): {
  title: string;
  source: string;
  excerpt: string;
  bodyParagraphs: string[];
  cleanBody: string;
} {
  const source = stripNewsHtml(article.source || 'শিক্ষা সংবাদ ডেস্ক').replace(/\s+/g, ' ').trim();
  let title = stripNewsHtml(article.title || '').replace(/\s+/g, ' ').trim();
  title = stripTrailingSource(title, source);
  const titleCmp = normalizeCmp(title);
  const sourceCmp = normalizeCmp(source);

  const rawExcerpt = stripTrailingSource(
    stripNewsHtml(article.excerpt || '').replace(/\s+/g, ' ').trim(),
    source
  );
  const excerptWithoutDupTitle = title
    ? rawExcerpt.replace(title, '').replace(/^[—–\-:|\s]+/, '').trim()
    : rawExcerpt;
  const excerptCmp = normalizeCmp(excerptWithoutDupTitle);
  const hasUsefulExcerpt =
    excerptWithoutDupTitle.length >= 24 &&
    excerptCmp !== titleCmp &&
    excerptCmp !== sourceCmp &&
    !excerptCmp.includes(titleCmp + ' ' + sourceCmp) &&
    !GENERIC_BOILERPLATE_RE.test(excerptWithoutDupTitle);

  const rawBody = stripNewsHtml(article.body || '');
  const rawParagraphs = rawBody
    .split(/\n+/)
    .map((p) => stripTrailingSource(p.replace(/\s+/g, ' ').trim(), source))
    .filter(Boolean);

  const seenSentences = new Set<string>();
  if (titleCmp) seenSentences.add(titleCmp);
  const bodyParagraphs: string[] = [];

  for (const para of rawParagraphs) {
    let p = para;
    if (title && p.startsWith(title) && p.length > title.length) {
      const rest = p.slice(title.length).replace(/^[—–\-:|\s]+/, '').trim();
      if (rest.length > 0) p = rest;
    }
    p = stripTrailingSource(p, source);

    const sentences = p.split(/(?<=[।?!])\s+/).map((s) => s.trim()).filter(Boolean);
    const keptSentences: string[] = [];
    for (const s of sentences) {
      if (GENERIC_BOILERPLATE_RE.test(s)) continue;
      if (/^মূল\s+সূত্র\s*:/i.test(s)) continue;
      const sCmp = normalizeCmp(s);
      if (!sCmp || sCmp.length < 12) continue;
      if (sCmp === sourceCmp || sCmp === titleCmp) continue;
      if (titleCmp && sourceCmp && (sCmp === `${titleCmp} ${sourceCmp}` || sCmp === `${sourceCmp} ${titleCmp}`)) {
        continue;
      }
      if (seenSentences.has(sCmp)) continue;
      const tokens = new Set(sCmp.split(' ').filter((w) => w.length >= 2));
      let nearDup = false;
      if (tokens.size >= 4) {
        for (const prev of seenSentences) {
          if (prev === titleCmp && bodyParagraphs.length > 0) continue;
          const prevToks = new Set(prev.split(' ').filter((w) => w.length >= 2));
          if (prevToks.size < 4) continue;
          let common = 0;
          for (const t of tokens) {
            if (prevToks.has(t)) common++;
          }
          if (common / Math.min(tokens.size, prevToks.size) >= 0.78) {
            nearDup = true;
            break;
          }
        }
      }
      if (nearDup) continue;
      seenSentences.add(sCmp);
      keptSentences.push(s);
    }
    if (keptSentences.length > 0) {
      bodyParagraphs.push(keptSentences.join(' '));
    }
  }

  let finalExcerpt = '';
  if (hasUsefulExcerpt) {
    finalExcerpt = excerptWithoutDupTitle;
  } else if (bodyParagraphs.length > 0) {
    const first = bodyParagraphs[0];
    finalExcerpt = first.length > 220 ? `${first.slice(0, 217).trim()}…` : first;
  } else {
    finalExcerpt = `${source} প্রকাশিত গুরুত্বপূর্ণ শিক্ষা সংবাদ।`;
  }

  // Ensure card excerpt isn't literally repeated as the only paragraph if body is already identical
  const finalBodyParagraphs =
    bodyParagraphs.length > 0
      ? bodyParagraphs
      : [
          `এই প্রতিবেদনটি ${source} থেকে সংগৃহীত। মূল প্রতিবেদনের সম্পূর্ণ বিবরণ জানতে নিচের “মূল সূত্র দেখুন” বাটনে ক্লিক করুন।`,
        ];

  return {
    title,
    source,
    excerpt: finalExcerpt,
    bodyParagraphs: finalBodyParagraphs,
    cleanBody: finalBodyParagraphs.join('\n\n'),
  };
}
