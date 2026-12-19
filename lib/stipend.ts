/**
 * Stipend display rules (client-safe, no DB imports).
 * "0", "0.00", "", "none", "nil", "unpaid", "free", "-", "n/a" -> "Unpaid".
 * A plain positive number (e.g. "5000") -> "₹5,000 per month".
 * Anything else (e.g. "₹3,000 - ₹5,000", "Performance based") is shown as typed.
 */
const UNPAID_WORDS = new Set(['', '0', 'none', 'nil', 'no', 'unpaid', 'free', '-', 'na', 'n/a', 'not paid', 'no stipend']);

export function isUnpaidStipend(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    const text = String(value).trim().toLowerCase().replace(/[₹,\s]/g, ' ').trim();
    if (UNPAID_WORDS.has(text)) return true;
    const n = Number(text.replace(/\s/g, ''));
    return Number.isFinite(n) && n <= 0;
}

export function formatStipend(value: unknown): string {
    if (isUnpaidStipend(value)) return 'Unpaid';
    const raw = String(value).trim();
    const n = Number(raw.replace(/[₹,\s]/g, ''));
    if (Number.isFinite(n) && /^[₹\s\d,.]+$/.test(raw)) return `₹${n.toLocaleString('en-IN')} per month`;
    return raw;
}

/** Value to store in the DB: unpaid variants become "Unpaid", the rest is kept as typed. */
export function normalizeStipend(value: unknown): string {
    return isUnpaidStipend(value) ? 'Unpaid' : String(value).trim();
}
