import { Contact, MessageSlotNumber } from '../types';

/**
 * Returns today's date in YYYY-MM-DD using local timezone.
 */
export function getTodayISO(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Converts YYYY-MM-DD to Brazilian format DD/MM/AAAA.
 */
export function formatDateBR(isoDate?: string | null): string {
  if (!isoDate) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

/**
 * Formats an ISO timestamp to DD/MM/AAAA HH:mm.
 */
export function formatDateTimeBR(isoTimestamp?: string | null): string {
  if (!isoTimestamp) return '—';
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return '—';
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} às ${hh}:${min}`;
}

/**
 * Converts DD/MM/AAAA string to YYYY-MM-DD if valid, otherwise null.
 */
export function parseDateBRToISO(brDate: string): string | null {
  const clean = brDate.trim();
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(clean);
  if (!match) return null;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) {
    return null;
  }
  const dateObj = new Date(year, month - 1, day);
  if (
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== month - 1 ||
    dateObj.getDate() !== day
  ) {
    return null;
  }
  return `${match[3]}-${match[2]}-${match[1]}`;
}

/**
 * Strips all non-digits from a phone string.
 */
export function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  // If user pasted with country code 55 and total 12-13 digits, normalize for comparison
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits.slice(2);
  }
  return digits;
}

/**
 * Masks Brazilian phone numbers as (XX) XXXXX-XXXX or (XX) XXXX-XXXX.
 */
export function formatPhoneBR(value: string): string {
  const digits = normalizePhone(value).slice(0, 11);
  if (!digits) return '';
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  }
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7, 11)}`;
}

export interface ParsedContactEntry {
  name: string;
  phone: string; // Formatted BR phone
  normalizedPhone: string; // Digits only
}

/**
 * Extracts a client name and Brazilian phone number pasted together in a single field.
 * Supports formats like:
 * - "Maria Oliveira (11) 99999-9999"
 * - "Maria Oliveira - +55 11 98765-4321"
 * - "(11) 99999-9999 Maria Oliveira"
 * - "Maria Oliveira\t11999999999"
 * - "Maria Oliveira\n(11) 99999-9999"
 */
export function parseCombinedContact(raw: string): ParsedContactEntry | null {
  const cleaned = raw.replace(/\r/g, ' ').replace(/\n+/g, ' ').replace(/\t+/g, ' ').trim();
  if (!cleaned) return null;

  // Match Brazilian phone pattern (optional +55, optional parentheses around DDD, 8-13 digits with spaces/dashes/dots)
  const phoneRegex =
    /(?:\+?\s*55[\s.-]*)?(?:\(?\d{2}\)?[\s.-]*)?\d{4,5}[\s.-]*\d{4}\b/;
  const match = phoneRegex.exec(cleaned);

  let rawPhone = '';
  let namePart = cleaned;

  if (match && match[0]) {
    rawPhone = match[0];
    namePart = (
      cleaned.slice(0, match.index) +
      ' ' +
      cleaned.slice(match.index + match[0].length)
    ).trim();
  } else {
    // Fallback: look for any contiguous sequence of 8-13 digits
    const digitsMatch = /\+?\d{8,13}/.exec(cleaned);
    if (!digitsMatch) return null;
    rawPhone = digitsMatch[0];
    namePart = (
      cleaned.slice(0, digitsMatch.index) +
      ' ' +
      cleaned.slice(digitsMatch.index + digitsMatch[0].length)
    ).trim();
  }

  const normalized = normalizePhone(rawPhone);
  if (normalized.length < 8) return null;

  // Remove common leftover separators around the name
  const cleanName = namePart
    .replace(/^[\s\-–—,;:|/•·]+|[\s\-–—,;:|/•·]+$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleanName) return null;

  return {
    name: cleanName,
    phone: formatPhoneBR(normalized),
    normalizedPhone: normalized,
  };
}

/**
 * Parses one or multiple contacts pasted into a single field (supports newline-separated lists).
 */
export function parseCombinedContactsInput(raw: string): ParsedContactEntry[] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // If 2 lines and one has no phone and the other has no name (e.g. WhatsApp paste: Name\nPhone)
  if (lines.length === 2) {
    const first = parseCombinedContact(lines[0]);
    const second = parseCombinedContact(lines[1]);
    if (!first && !second) {
      const merged = parseCombinedContact(`${lines[0]} ${lines[1]}`);
      return merged ? [merged] : [];
    }
  }

  const results: ParsedContactEntry[] = [];
  for (let i = 0; i < lines.length; i++) {
    const parsed = parseCombinedContact(lines[i]);
    if (parsed) {
      results.push(parsed);
    } else if (i + 1 < lines.length) {
      const paired = parseCombinedContact(`${lines[i]} ${lines[i + 1]}`);
      if (paired) {
        results.push(paired);
        i += 1;
      }
    }
  }
  return results;
}

/**
 * Builds a WhatsApp wa.me URL containing ONLY the exact provided message text.
 */
export function buildWhatsAppUrl(phone: string, text?: string): string {
  const raw = normalizePhone(phone);
  const fullNumber = raw.startsWith('55') && raw.length >= 12 ? raw : `55${raw}`;
  const base = `https://wa.me/${fullNumber}`;
  if (text && text.trim()) {
    return `${base}?text=${encodeURIComponent(text)}`;
  }
  return base;
}

/**
 * Generates a unique ID safely without relying on external libraries.
 */
export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Returns the most recent message date (YYYY-MM-DD) for a contact.
 */
export function getLastApproachDate(contact: Contact): string | null {
  const dates: string[] = [];
  if (contact.messages[1]?.date) dates.push(contact.messages[1].date);
  if (contact.messages[2]?.date) dates.push(contact.messages[2].date);
  if (contact.messages[3]?.date) dates.push(contact.messages[3].date);
  for (const ev of contact.history) {
    if (ev.date) dates.push(ev.date);
  }
  if (dates.length === 0) return null;
  dates.sort((a, b) => b.localeCompare(a));
  return dates[0];
}

/**
 * Returns the highest slot number sent for a contact (0 if none).
 */
export function getHighestSlot(contact: Contact): 0 | MessageSlotNumber {
  if (contact.messages[3]?.text || contact.history.some((h) => h.slot === 3)) return 3;
  if (contact.messages[2]?.text || contact.history.some((h) => h.slot === 2)) return 2;
  if (contact.messages[1]?.text || contact.history.some((h) => h.slot === 1)) return 1;
  return 0;
}

/**
 * Returns a date YYYY-MM-DD shifted by deltaDays from today.
 */
export function getRelativeDateISO(deltaDays: number): string {
  const d = new Date();
  d.setDate(d.getDate() + deltaDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Safely copies text to the clipboard with fallback for iframes.
 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

/**
 * Slot visual token helpers (consistent across app).
 */
export function getSlotMeta(slot: MessageSlotNumber) {
  switch (slot) {
    case 1:
      return {
        label: '1ª mensagem',
        shortLabel: '1ª msg',
        color: '#2563EB',
        textClass: 'text-blue-700',
        bgSoftClass: 'bg-blue-50',
        borderClass: 'border-blue-200',
        btnClass: 'bg-blue-600 hover:bg-blue-700 text-white',
        ringClass: 'focus:ring-blue-500/20 focus:border-blue-500',
      };
    case 2:
      return {
        label: '2ª mensagem',
        shortLabel: '2ª msg',
        color: '#EA580C',
        textClass: 'text-orange-700',
        bgSoftClass: 'bg-orange-50',
        borderClass: 'border-orange-200',
        btnClass: 'bg-orange-600 hover:bg-orange-700 text-white',
        ringClass: 'focus:ring-orange-500/20 focus:border-orange-500',
      };
    case 3:
      return {
        label: '3ª mensagem',
        shortLabel: '3ª msg',
        color: '#7C3AED',
        textClass: 'text-violet-700',
        bgSoftClass: 'bg-violet-50',
        borderClass: 'border-violet-200',
        btnClass: 'bg-violet-600 hover:bg-violet-700 text-white',
        ringClass: 'focus:ring-violet-500/20 focus:border-violet-500',
      };
  }
}
