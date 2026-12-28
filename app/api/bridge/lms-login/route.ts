import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import sql from '@/lib/db';
import { comparePasswords } from '@/lib/auth-server';
import { hit, reset } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// bcrypt hash of a random string: the same work is done when the email is unknown.
const DUMMY_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.qd2sT6oYlpW4Q8B2l8z9xKpJfYyG';

const answer = (body: object, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * Called by the LMS server when someone signs in there: is this website email and password right?
 * A right answer is not enough to get in: the LMS also checks that the person was approved for a program.
 * Only the LMS can ask (it signs each call with LMS_SSO_SECRET), and passwords are never logged or stored.
 */
export async function POST(request: NextRequest) {
    try {
        const secret = process.env.LMS_SSO_SECRET || '';
        if (secret.length < 32) return answer({ error: 'not-configured' }, 503);
        try {
            jwt.verify((request.headers.get('authorization') || '').replace(/^Bearer /, ''), secret, {
                algorithms: ['HS256'], issuer: 'codesprintlabs-lms', audience: 'codesprintlabs.com-api', maxAge: '2m', clockTolerance: 30,
            });
        } catch {
            return answer({ error: 'refused' }, 401);
        }

        const body = await request.json().catch(() => ({}));
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!email || !password || email.length > 254 || password.length > 200) return answer({ error: 'wrong' }, 422);

        // The same per-account limit as the website's own login. The limit per network is high,
        // because a whole class signs in from one college Wi-Fi.
        const ip = String(body.ip || 'unknown').slice(0, 64);
        const accountKey = `login:acct:${email}`;
        const [byIp, byAccount] = await Promise.all([hit(`lms-login:ip:${ip}`, 300, 15 * 60), hit(accountKey, 8, 15 * 60)]);
        if (!byIp.ok || !byAccount.ok) return answer({ error: 'too-many' }, 429);

        const rows = await sql`
            SELECT password, status, email_verified_at
            FROM users WHERE LOWER(email) = ${email} LIMIT 1
        `;
        const user = rows[0];
        const right = await comparePasswords(password, user?.password || DUMMY_HASH);
        if (!user || !right) return answer({ error: 'wrong' }, 422);

        await reset(accountKey);
        if (user.status === 'blocked') return answer({ error: 'blocked' }, 403);
        // An unconfirmed address may belong to somebody else.
        if (!user.email_verified_at) return answer({ error: 'unverified' }, 403);
        return answer({ ok: true });
    } catch (error) {
        console.error('POST /api/bridge/lms-login error:', error);
        return answer({ error: 'server' }, 500);
    }
}
