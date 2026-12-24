import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { HUB_URL, hubBlockedReason, hubTicket } from '@/lib/hub';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** One-click login to the Team Hub: a hub link with a ticket that lasts 60 seconds and works once. */
export async function POST() {
    try {
        const user = await getAuthUser();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        const blocked = await hubBlockedReason(user);
        if (blocked) return NextResponse.json({ message: blocked.message }, { status: blocked.status });

        return NextResponse.json(
            { status: 'success', url: `${HUB_URL}/sso#ticket=${hubTicket(user.id, 'codesprintlabs-hub')}` },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error: any) {
        console.error('POST /api/hub/ticket error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
