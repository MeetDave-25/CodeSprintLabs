import webpush from 'web-push';
import sql from '@/lib/db';

/**
 * Web push ("phone notifications"): lock screen / home screen alerts on Android,
 * iPhone (site added to Home Screen, iOS 16.4+) and desktop browsers.
 *
 * Needs NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and optionally
 * VAPID_SUBJECT in the environment. Without them every send is a no-op, so the
 * in-app notifications keep working.
 */

export interface PushPayload {
    title: string;
    body: string;
    /** Page to open when the notification is tapped. */
    url?: string;
    /** Same tag replaces an older notification instead of stacking. */
    tag?: string;
}

let ensured = false;
export async function ensurePushSchema() {
    if (ensured) return;
    await sql`
        CREATE TABLE IF NOT EXISTS push_subscriptions (
            id SERIAL PRIMARY KEY,
            "userId" TEXT NOT NULL,
            endpoint TEXT NOT NULL UNIQUE,
            p256dh TEXT NOT NULL,
            auth TEXT NOT NULL,
            "userAgent" TEXT,
            created_at TIMESTAMP NOT NULL DEFAULT NOW(),
            "lastUsedAt" TIMESTAMP
        )
    `;
    await sql`CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions ("userId")`;
    ensured = true;
}

let configured: boolean | null = null;
function configure(): boolean {
    if (configured !== null) return configured;
    const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    const priv = process.env.VAPID_PRIVATE_KEY;
    if (!pub || !priv) {
        console.warn('[push] VAPID keys are not set; phone notifications are disabled.');
        configured = false;
        return false;
    }
    webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:contact@codesprintlabs.com', pub, priv);
    configured = true;
    return true;
}

export function pushEnabled() {
    return configure();
}

export interface SubscriptionInput {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
}

/** Validates a browser PushSubscription JSON. Returns null if it is not usable. */
export function cleanSubscription(sub: SubscriptionInput | null | undefined) {
    const endpoint = typeof sub?.endpoint === 'string' ? sub.endpoint.trim() : '';
    const p256dh = typeof sub?.keys?.p256dh === 'string' ? sub.keys.p256dh : '';
    const auth = typeof sub?.keys?.auth === 'string' ? sub.keys.auth : '';
    if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth || p256dh.length > 200 || auth.length > 100) {
        return null;
    }
    return { endpoint, p256dh, auth };
}

export async function saveSubscription(userId: string, sub: { endpoint: string; p256dh: string; auth: string }, userAgent?: string | null) {
    await ensurePushSchema();
    // An endpoint belongs to one browser; if another account logs in there, it moves to them.
    await sql`
        INSERT INTO push_subscriptions ("userId", endpoint, p256dh, auth, "userAgent")
        VALUES (${userId}, ${sub.endpoint}, ${sub.p256dh}, ${sub.auth}, ${(userAgent || '').slice(0, 300) || null})
        ON CONFLICT (endpoint) DO UPDATE SET
            "userId" = EXCLUDED."userId", p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth,
            "userAgent" = EXCLUDED."userAgent"
    `;
}

export async function removeSubscription(userId: string, endpoint: string) {
    await ensurePushSchema();
    await sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint} AND "userId" = ${userId}`;
}

export async function countSubscriptions(userId: string): Promise<number> {
    await ensurePushSchema();
    const r = await sql`SELECT COUNT(*)::int AS n FROM push_subscriptions WHERE "userId" = ${userId}`;
    return Number(r[0]?.n) || 0;
}

async function sendToRows(rows: any[], payload: PushPayload) {
    if (!rows.length) return { sent: 0 };
    const body = JSON.stringify({
        title: payload.title.slice(0, 120),
        body: payload.body.slice(0, 300),
        url: payload.url || '/student/dashboard',
        tag: payload.tag,
    });
    const dead: string[] = [];
    const ok: string[] = [];
    await Promise.allSettled(
        rows.map(async (r) => {
            try {
                await webpush.sendNotification(
                    { endpoint: r.endpoint, keys: { p256dh: r.p256dh, auth: r.auth } },
                    body,
                    { TTL: 60 * 60 * 24, timeout: 8000, urgency: 'high' }
                );
                ok.push(r.endpoint);
            } catch (err: any) {
                // 404/410: the phone unsubscribed or the app was removed. Forget it.
                if (err?.statusCode === 404 || err?.statusCode === 410) dead.push(r.endpoint);
                else console.error('[push] send failed:', err?.statusCode || '', err?.body || err?.message);
            }
        })
    );
    if (dead.length) await sql`DELETE FROM push_subscriptions WHERE endpoint = ANY(${dead})`;
    if (ok.length) await sql`UPDATE push_subscriptions SET "lastUsedAt" = NOW() WHERE endpoint = ANY(${ok})`;
    return { sent: ok.length };
}

/** Push to every device of these users. Never throws. */
export async function pushToUsers(userIds: (string | number)[], payload: PushPayload) {
    try {
        if (!configure() || !userIds.length) return { sent: 0 };
        await ensurePushSchema();
        const ids = Array.from(new Set(userIds.map(String)));
        const rows = await sql`SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE "userId" = ANY(${ids})`;
        return await sendToRows(rows as any[], payload);
    } catch (error) {
        console.error('[push] pushToUsers error:', error);
        return { sent: 0 };
    }
}

/** Push to every admin device. Never throws. */
export async function pushToAdmins(payload: PushPayload) {
    try {
        if (!configure()) return { sent: 0 };
        await ensurePushSchema();
        const rows = await sql`
            SELECT p.endpoint, p.p256dh, p.auth
            FROM push_subscriptions p
            JOIN users u ON u.id::text = p."userId"
            WHERE u.role = 'admin'
        `;
        return await sendToRows(rows as any[], payload);
    } catch (error) {
        console.error('[push] pushToAdmins error:', error);
        return { sent: 0 };
    }
}
