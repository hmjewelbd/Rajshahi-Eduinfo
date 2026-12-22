import { toBengaliDigits } from '../types';

/**
 * Splits a question/sub-question line into clean text and a bracket-free trailing mark.
 * Handles formats like:
 * - "ক. জ্ঞানমূলক প্রশ্ন? [১]" -> { text: "ক. জ্ঞানমূলক প্রশ্ন?", mark: "১" }
 * - "খ. ব্যাখ্যা করো। (২)" -> { text: "খ. ব্যাখ্যা করো।", mark: "২" }
 * - "গ. নির্ণয় করো।\t৩" -> { text: "গ. নির্ণয় করো।", mark: "৩" }
 * - "ঘ. বিশ্লেষণ করো।  4" -> { text: "ঘ. বিশ্লেষণ করো।", mark: "4" }
 */
export function extractTrailingMark(raw: string): { text: string; mark: string } {
  const input = String(raw || '').trim();
  if (!input) return { text: '', mark: '' };

  // Tab-separated explicit mark (e.g. "ক. ... \t১")
  const tabMatch = input.match(/^([\s\S]+?)\t+([০-৯0-9.×xX=+\s]+)$/);
  if (tabMatch) {
    return {
      text: tabMatch[1].trim(),
      mark: tabMatch[2].trim().replace(/[\[\]()]/g, ''),
    };
  }

  // Trailing bracketed or parenthesized mark (e.g. "[১]", "(১০)", "[.৫×১০=৫]")
  const bracketMatch = input.match(/^([\s\S]+?)\s*[\[(]\s*([০-৯0-9.×xX=+]+)\s*[\])]\s*$/);
  if (bracketMatch) {
    return {
      text: bracketMatch[1].trim(),
      mark: bracketMatch[2].trim(),
    };
  }

  return { text: input, mark: '' };
}

/**
 * Removes surrounding brackets around a mark label and formats numbers in Bengali digits.
 */
export function formatCleanMark(mark: number | string): string {
  const s = String(mark ?? '').trim().replace(/^[\[(]+|[\])]+$/g, '').trim();
  if (!s) return '';
  return toBengaliDigits(s);
}

/**
 * Formats a concise section mark expression with zero brackets, matching real exam sheets:
 * e.g. 20×1=20 -> "২০×১=২০", or mixed marks -> "মান: ৩৫".
 */
export function formatSectionMarksExpression(
  marksList: number[],
  answerCount?: number,
  sectionMarksOverride?: number
): string {
  if (typeof sectionMarksOverride === 'number' && sectionMarksOverride > 0) {
    if (typeof answerCount === 'number' && answerCount > 0 && marksList.length > 0) {
      const perQ = Number((sectionMarksOverride / answerCount).toFixed(2));
      if (Number.isInteger(perQ) || perQ === 0.5) {
        return `${toBengaliDigits(answerCount)}×${toBengaliDigits(perQ)}=${toBengaliDigits(sectionMarksOverride)}`;
      }
    }
    return toBengaliDigits(sectionMarksOverride);
  }
  if (!marksList.length) return '';
  const effectiveCount =
    typeof answerCount === 'number' && answerCount > 0 && answerCount < marksList.length
      ? answerCount
      : marksList.length;
  const first = marksList[0];
  const allSame = marksList.every((m) => m === first);
  if (allSame && effectiveCount > 1) {
    const total = Number((effectiveCount * first).toFixed(2));
    return `${toBengaliDigits(effectiveCount)}×${toBengaliDigits(first)}=${toBengaliDigits(total)}`;
  }
  if (effectiveCount < marksList.length) {
    const sliceSum = Number(
      marksList
        .slice(0, effectiveCount)
        .reduce((acc, m) => acc + (Number(m) || 0), 0)
        .toFixed(2)
    );
    return toBengaliDigits(sliceSum);
  }
  const total = Number(marksList.reduce((acc, m) => acc + (Number(m) || 0), 0).toFixed(2));
  return toBengaliDigits(total);
}

/**
 * Splits a leading Bengali/English serial marker (e.g. "ক. ...", "i. ...") for clean hanging indents.
 */
export function splitLeadingSerial(raw: string): { serial: string; rest: string } {
  const s = String(raw || '').trim();
  const m = s.match(/^([ক-হঅ-ঔa-zA-Z0-9০-৯ivxIVX]+[.)।])\s+([\s\S]+)$/);
  if (m) return { serial: m[1], rest: m[2] };
  return { serial: '', rest: s };
}

/**
 * Splits a numeric Bengali/English string into individual digit boxes (used for Subject Code mini-boxes).
 */
export function splitSubjectCodeDigits(code?: string): string[] {
  const cleaned = String(code || '').trim().replace(/\s+/g, '');
  if (!cleaned) return [];
  return Array.from(cleaned).slice(0, 6);
}
