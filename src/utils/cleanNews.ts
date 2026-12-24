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
  /^বিস্তারিত\s+মূল\s+প্রতিবেদন\s+পড়তে\s+নিচের\s+যাচাইকৃত\s+সূত্র\s+লিংকে\s+ভিজিট\s+করুন/i;

/**
 * Cleans an article for pure, readable, repetition-free display even if older Firestore docs contain HTML entities or duplicated headlines.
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
    !excerptCmp.includes(titleCmp + ' ' + sourceCmp);

  const rawBody = stripNewsHtml(article.body || '');
  const rawParagraphs = rawBody
    .split(/\n+/)
    .map((p) => stripTrailingSource(p.replace(/\s+/g, ' ').trim(), source))
    .filter(Boolean);

  const seenCmp = new Set<string>();
  if (titleCmp) seenCmp.add(titleCmp);
  const bodyParagraphs: string[] = [];

  for (const para of rawParagraphs) {
    if (GENERIC_BOILERPLATE_RE.test(para)) continue;
    let p = para;
    // If paragraph starts with exact title followed by punctuation/space, strip that prefix
    if (title && p.startsWith(title) && p.length > title.length) {
      const rest = p.slice(title.length).replace(/^[—–\-:|\s]+/, '').trim();
      if (rest.length > 0) p = rest;
    }
    p = stripTrailingSource(p, source);
    const pCmp = normalizeCmp(p);
    if (!pCmp || pCmp.length < 12) continue;
    if (pCmp === sourceCmp || pCmp === titleCmp) continue;
    if (seenCmp.has(pCmp)) continue;
    // Skip paragraphs that are merely "title + source"
    if (titleCmp && sourceCmp && (pCmp === `${titleCmp} ${sourceCmp}` || pCmp === `${sourceCmp} ${titleCmp}`)) {
      continue;
    }
    seenCmp.add(pCmp);
    bodyParagraphs.push(p);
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
