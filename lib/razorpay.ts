import { createHmac, timingSafeEqual } from 'node:crypto';

/** Razorpay server helpers. Keys come only from the environment. */
export function razorpayKeys(): { keyId: string; secret: string } | null {
    const keyId = process.env.RAZORPAY_KEY_ID || '';
    const secret = process.env.RAZORPAY_KEY_SECRET || '';
    return keyId && secret ? { keyId, secret } : null;
}

function authHeader(k: { keyId: string; secret: string }) {
    return 'Basic ' + Buffer.from(`${k.keyId}:${k.secret}`).toString('base64');
}

export async function createOrder(amountPaise: number, receipt: string, notes: Record<string, string>) {
    const k = razorpayKeys();
    if (!k) throw new Error('Razorpay is not configured');
    const res = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: { Authorization: authHeader(k), 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt: receipt.slice(0, 40), notes }),
        cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Razorpay order failed (${res.status})`);
    return (await res.json()) as { id: string; amount: number; currency: string };
}

export async function fetchOrder(orderId: string) {
    const k = razorpayKeys();
    if (!k) throw new Error('Razorpay is not configured');
    const res = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(orderId)}`, {
        headers: { Authorization: authHeader(k) },
        cache: 'no-store',
    });
    if (!res.ok) return null;
    return (await res.json()) as { id: string; amount: number; amount_paid: number; status: string; notes?: Record<string, string> };
}

/** Razorpay checkout signature = HMAC_SHA256(order_id + "|" + payment_id, key_secret). */
export function validSignature(orderId: string, paymentId: string, signature: string): boolean {
    const k = razorpayKeys();
    if (!k || !orderId || !paymentId || !signature) return false;
    const expected = createHmac('sha256', k.secret).update(`${orderId}|${paymentId}`).digest('hex');
    const a = Buffer.from(expected);
    const b = Buffer.from(String(signature));
    return a.length === b.length && timingSafeEqual(a, b);
}
