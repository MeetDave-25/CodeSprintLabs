import sql from '@/lib/db';
import { headers } from 'next/headers';

/**
 * Database-backed rate limiting (Vercel runs many instances, so in-memory counters
 * would not hold). Fixed windows per key, e.g. "login:ip:1.2.3.4".
 */
let ensured = false;
async function ensureTable() {
    if (ensured) return;
    await sql`
        CREATE TABLE IF NOT EXISTS rate_limits (
            key TEXT PRIMARY KEY,
            count INTEGER NOT NULL DEFAULT 0,
            window_start TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
    `;
    ensured = true;
}

/** Client IP as seen by Vercel (first hop of x-forwarded-for). */
export function clientIp(): string {
    try {
        const h = headers();
        const fwd = h.get('x-forwarded-for') || '';
        return (fwd.split(',')[0] || h.get('x-real-ip') || 'unknown').trim().slice(0, 64);
    } catch {
        return 'unknown';
    }
}

/**
 * Counts one hit for `key`. Returns ok=false once more than `limit` hits happened
 * within `windowSec`. Fails open (allows) if the database is unreachable, so a
 * limiter problem never locks everyone out.
 */
export async function hit(key: string, limit: number, windowSec: number): Promise<{ ok: boolean; retryAfter: number }> {
    try {
        await ensureTable();
        const rows = await sql`
            INSERT INTO rate_limits (key, count, window_start) VALUES (${key}, 1, NOW())
            ON CONFLICT (key) DO UPDATE SET
                count = CASE WHEN rate_limits.window_start < NOW() - make_interval(secs => ${windowSec})
                             THEN 1 ELSE rate_limits.count + 1 END,
                window_start = CASE WHEN rate_limits.window_start < NOW() - make_interval(secs => ${windowSec})
                                    THEN NOW() ELSE rate_limits.window_start END
            RETURNING count, EXTRACT(EPOCH FROM (window_start + make_interval(secs => ${windowSec}) - NOW()))::int AS left
        `;
        const r = rows[0];
        if (Math.random() < 0.01) {
            // Occasional cleanup of old windows
            sql`DELETE FROM rate_limits WHERE window_start < NOW() - INTERVAL '1 day'`.catch(() => {});
        }
        return { ok: Number(r.count) <= limit, retryAfter: Math.max(1, Number(r.left) || windowSec) };
    } catch (e) {
        console.error('rate limit error', e);
        return { ok: true, retryAfter: 0 };
    }
}

/** Clears a key (e.g. failed-login counter after a successful login). */
export async function reset(key: string) {
    try {
        await ensureTable();
        await sql`DELETE FROM rate_limits WHERE key = ${key}`;
    } catch { /* ignore */ }
}

/** Standard 429 body + Retry-After header. */
export function tooMany(retryAfter: number, what = 'attempts') {
    const mins = Math.ceil(retryAfter / 60);
    return new Response(
        JSON.stringify({ message: `Too many ${what}. Please try again in ${mins} minute${mins === 1 ? '' : 's'}.` }),
        { status: 429, headers: { 'Content-Type': 'application/json', 'Retry-After': String(retryAfter) } },
    );
}

/** Generic message for unexpected (500) errors: details stay in the server log. */
export function publicError(error: unknown): string {
    if (process.env.NODE_ENV !== 'production') return (error as any)?.message || String(error);
    return 'Something went wrong. Please try again.';
}
