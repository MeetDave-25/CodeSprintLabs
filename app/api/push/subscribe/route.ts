import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { cleanSubscription, countSubscriptions, pushEnabled, removeSubscription, saveSubscription } from '@/lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** GET: is push available on the server, and how many devices this user has turned on. */
export async function GET() {
    const user = await getAuthUser();
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    try {
        return NextResponse.json({ enabled: pushEnabled(), devices: await countSubscriptions(String(user.id)) });
    } catch (error: any) {
        console.error('GET /api/push/subscribe error:', error);
        return NextResponse.json({ message: 'Could not load notification settings' }, { status: 500 });
    }
}

/** POST { subscription }: save this browser/phone for push notifications. */
export async function POST(request: NextRequest) {
    const user = await getAuthUser();
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    try {
        const body = await request.json().catch(() => ({}));
        const sub = cleanSubscription(body.subscription);
        if (!sub) return NextResponse.json({ message: 'Invalid subscription' }, { status: 422 });
        await saveSubscription(String(user.id), sub, request.headers.get('user-agent'));
        return NextResponse.json({ status: 'success' });
    } catch (error: any) {
        console.error('POST /api/push/subscribe error:', error);
        return NextResponse.json({ message: 'Could not turn on notifications' }, { status: 500 });
    }
}

/** DELETE { endpoint }: stop push notifications on this browser/phone. */
export async function DELETE(request: NextRequest) {
    const user = await getAuthUser();
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    try {
        const body = await request.json().catch(() => ({}));
        const endpoint = typeof body.endpoint === 'string' ? body.endpoint : '';
        if (!endpoint) return NextResponse.json({ message: 'Missing endpoint' }, { status: 422 });
        await removeSubscription(String(user.id), endpoint);
        return NextResponse.json({ status: 'success' });
    } catch (error: any) {
        console.error('DELETE /api/push/subscribe error:', error);
        return NextResponse.json({ message: 'Could not turn off notifications' }, { status: 500 });
    }
}
