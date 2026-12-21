import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { comparePasswords, signJwt } from '@/lib/auth-server';
import { hit, reset, clientIp, tooMany, publicError } from '@/lib/rate-limit';

// bcrypt hash of a random string; used to equalise timing for unknown emails.
const DUMMY_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8.qd2sT6oYlpW4Q8B2l8z9xKpJfYyG';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json().catch(() => ({}));
        const { email, password } = body;

        if (typeof email !== 'string' || typeof password !== 'string' || !email || !password || email.length > 254 || password.length > 200) {
            return NextResponse.json(
                {
                    message: 'The email and password fields are required.',
                    errors: {
                        email: !email ? ['The email field is required.'] : [],
                        password: !password ? ['The password field is required.'] : [],
                    },
                },
                { status: 422 }
            );
        }

        const trimmedEmail = String(email).trim().toLowerCase();

        // Brute-force protection: per IP and per account.
        const ipHit = await hit(`login:ip:${clientIp()}`, 20, 15 * 60);
        if (!ipHit.ok) return tooMany(ipHit.retryAfter, 'login attempts');
        const accountKey = `login:acct:${trimmedEmail}`;
        const acctHit = await hit(accountKey, 8, 15 * 60);
        if (!acctHit.ok) return tooMany(acctHit.retryAfter, 'login attempts for this account');

        // Query user from Neon DB
        const users = await sql`
            SELECT id, name, email, password, role, avatar, "totalPoints", status
            FROM users
            WHERE LOWER(email) = ${trimmedEmail}
            LIMIT 1
        `;

        if (!users || users.length === 0) {
            // Same work as a real check, so response time does not reveal whether the email exists.
            await comparePasswords(password, DUMMY_HASH);
            return NextResponse.json(
                {
                    message: 'The provided credentials are incorrect.',
                    errors: {
                        email: ['The provided credentials are incorrect.'],
                    },
                },
                { status: 422 }
            );
        }

        const user = users[0];

        // Verify password
        const passwordMatches = await comparePasswords(password, user.password);
        if (!passwordMatches) {
            return NextResponse.json(
                {
                    message: 'The provided credentials are incorrect.',
                    errors: {
                        email: ['The provided credentials are incorrect.'],
                    },
                },
                { status: 422 }
            );
        }

        // Check if user is blocked
        if (user.status === 'blocked') {
            return NextResponse.json(
                {
                    message: 'Your account has been blocked. Please contact support.',
                },
                { status: 403 }
            );
        }

        // Generate JWT token
        await reset(accountKey);
        const token = signJwt({
            id: user.id,
            email: user.email,
            role: user.role,
            name: user.name,
        });

        return NextResponse.json(
            {
                message: 'Login successful',
                user: {
                    id: String(user.id),
                    name: user.name,
                    email: user.email,
                    role: user.role,
                    avatar: user.avatar,
                    totalPoints: Number(user.totalPoints) || 0,
                },
                token,
                token_type: 'bearer',
            },
            { status: 200 }
        );
    } catch (error: any) {
        console.error('API /auth/login error:', error);
        return NextResponse.json(
            {
                message: publicError(error),
            },
            { status: 500 }
        );
    }
}

