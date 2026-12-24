import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { HUB_URL, hubBlockedReason, hubTicket } from '@/lib/hub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Can this student share to the Team Hub? Decides whether to ask after submitting a task. */
export async function GET() {
    try {
        const user = await getAuthUser();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        return NextResponse.json({ available: !(await hubBlockedReason(user)) });
    } catch (error) {
        console.error('GET /api/hub/update error:', error);
        return NextResponse.json({ available: false });
    }
}

/** Share (or don't) the logged-in user's latest submission of a task in the Team Hub: { taskId, share, note? }. */
export async function POST(request: NextRequest) {
    try {
        const user = await getAuthUser();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        const b = await request.json().catch(() => ({}));
        const taskId = String(b.taskId || '');
        if (!/^\d{1,18}$/.test(taskId) || typeof b.share !== 'boolean') {
            return NextResponse.json({ message: 'Invalid request' }, { status: 422 });
        }
        const blocked = await hubBlockedReason(user);
        if (blocked) return NextResponse.json({ message: blocked.message }, { status: blocked.status });

        let res: Response;
        let data: any;
        try {
            res = await fetch(`${HUB_URL}/api/bridge/update`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${hubTicket(user.id, 'codesprintlabs-hub-api')}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ taskId, share: b.share, note: String(b.note || '').slice(0, 500) }),
                cache: 'no-store',
                signal: AbortSignal.timeout(20_000),
            });
            data = await res.json();
        } catch (error) {
            console.error('Team Hub unreachable:', error);
            return NextResponse.json({ message: 'Team Hub is not answering right now. You can share it later from the hub.' }, { status: 502 });
        }
        if (!res.ok) {
            // A 401 here means the two projects disagree; the browser would treat it as "logged out".
            if (res.status === 401) console.error('Team Hub refused our ticket: check HUB_SSO_SECRET in both projects');
            return res.status === 401
                ? NextResponse.json({ message: 'Team Hub is not connected yet. Please try again later.' }, { status: 502 })
                : NextResponse.json({ message: data?.error || 'Something went wrong' }, { status: res.status });
        }
        return NextResponse.json(data);
    } catch (error) {
        console.error('POST /api/hub/update error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
