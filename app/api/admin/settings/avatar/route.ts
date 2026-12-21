import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const { avatarUrl } = body;

        if (!avatarUrl) {
            return NextResponse.json({ message: 'Avatar URL is required' }, { status: 400 });
        }

        await sql`
            UPDATE users SET avatar = ${avatarUrl}, updated_at = NOW()
            WHERE id = ${authUser.id}
        `;

        return NextResponse.json({ status: 'success', message: 'Avatar updated successfully', data: { avatarUrl } });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
