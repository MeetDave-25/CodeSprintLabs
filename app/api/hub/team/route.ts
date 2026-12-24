import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { HUB_URL, hubBlockedReason, hubTicket } from '@/lib/hub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Kudos wall, ranks and badges. They live in the Team Hub; this passes the request on for the logged-in user. */
async function callHub(body?: { to: string; emoji: string; message: string }) {
    const user = await getAuthUser();
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    const blocked = await hubBlockedReason(user);
    if (blocked) return NextResponse.json({ message: blocked.message }, { status: blocked.status });

    let res: Response;
    let data: any;
    try {
        res = await fetch(`${HUB_URL}/api/bridge/team`, {
            method: body ? 'POST' : 'GET',
            headers: {
                Authorization: `Bearer ${hubTicket(user.id, 'codesprintlabs-hub-api')}`,
                ...(body ? { 'Content-Type': 'application/json' } : {}),
            },
            body: body ? JSON.stringify(body) : undefined,
            cache: 'no-store',
            signal: AbortSignal.timeout(20_000),
        });
        data = await res.json();
    } catch (error) {
        console.error('Team Hub unreachable:', error);
        return NextResponse.json({ message: 'Team Hub is not answering right now. Please try again in a moment.' }, { status: 502 });
    }
    if (!res.ok) {
        // A 401 here means the two projects disagree; the browser would treat it as "logged out".
        if (res.status === 401) console.error('Team Hub refused our ticket: check HUB_SSO_SECRET in both projects');
        return res.status === 401
            ? NextResponse.json({ message: 'Team Hub is not connected yet. Please try again later.' }, { status: 502 })
            : NextResponse.json({ message: data?.error || 'Something went wrong' }, { status: res.status });
    }

    if (body) {
        // Bell menu here too. No phone alert: the hub already sends one.
        try {
            await sql`
                INSERT INTO notifications ("userId", title, message, type, "read", link, "createdAt", created_at, updated_at)
                SELECT u.id::text, ${`${body.emoji} ${user.name || 'A teammate'} gave you kudos`}, ${body.message}, 'kudos', false,
                       CASE WHEN u.role = 'admin' THEN '/admin/team-wall' ELSE '/student/team-wall' END, NOW(), NOW(), NOW()
                FROM users u WHERE u.id::text = ${body.to}
            `;
        } catch (error) {
            console.error('kudos bell notification error:', error);
        }
    }
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
}

export async function GET() {
    try {
        return await callHub();
    } catch (error) {
        console.error('GET /api/hub/team error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

export async function POST(request: NextRequest) {
    try {
        const b = await request.json().catch(() => ({}));
        const to = String(b.to || '');
        const emoji = String(b.emoji || '');
        const message = String(b.message || '').trim();
        if (!/^\d{1,18}$/.test(to)) return NextResponse.json({ message: 'Pick a teammate' }, { status: 422 });
        if (!message || message.length > 280) return NextResponse.json({ message: 'Write a short message (up to 280 characters).' }, { status: 422 });
        return await callHub({ to, emoji, message });
    } catch (error) {
        console.error('POST /api/hub/team error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
