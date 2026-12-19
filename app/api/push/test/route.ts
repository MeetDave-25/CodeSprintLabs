import { NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { pushToUsers } from '@/lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** POST: send a test notification to all of the current user's devices. */
export async function POST() {
    const user = await getAuthUser();
    if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    const { sent } = await pushToUsers([String(user.id)], {
        title: 'Notifications are on 🎉',
        body: 'You will get updates about your applications, tasks and documents here.',
        url: user.role === 'admin' ? '/admin/dashboard' : '/student/dashboard',
        tag: 'test',
    });
    if (!sent) return NextResponse.json({ message: 'No device received it. Turn notifications on first.' }, { status: 404 });
    return NextResponse.json({ status: 'success', sent });
}
