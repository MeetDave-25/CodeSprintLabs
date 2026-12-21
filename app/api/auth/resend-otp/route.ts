import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { hit, clientIp, tooMany } from '@/lib/rate-limit';
import { randomInt } from 'node:crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json().catch(() => ({}));
        const { email } = body;
        if (!email) {
            return NextResponse.json({ message: 'Email is required' }, { status: 422 });
        }

        if (typeof email !== 'string' || email.length > 254) {
            return NextResponse.json({ message: 'Email is required' }, { status: 422 });
        }
        const limited = await hit(`otp:resend:${email.trim().toLowerCase()}`, 3, 15 * 60);
        if (!limited.ok) return tooMany(limited.retryAfter, 'code requests');
        const ipLimited = await hit(`otp:resend:ip:${clientIp()}`, 10, 60 * 60);
        if (!ipLimited.ok) return tooMany(ipLimited.retryAfter, 'code requests');

        const users = await sql`SELECT id FROM users WHERE email = ${email} LIMIT 1`;
        if (!users || users.length === 0) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        const code = randomInt(100000, 1000000).toString(); // cryptographically secure
        const expiry = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

        await sql`
            UPDATE users SET
                verification_code = ${code},
                verification_code_expires_at = ${expiry.toISOString()},
                updated_at = NOW()
            WHERE id = ${users[0].id}
        `;

        return NextResponse.json({ status: 'success', message: 'OTP sent successfully' });
    } catch (error: any) {
        console.error('POST /api/auth/resend-otp error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
