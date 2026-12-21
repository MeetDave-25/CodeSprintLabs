import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const { avatarUrl } = body;

        if (!avatarUrl) {
            return NextResponse.json({ message: 'avatarUrl is required' }, { status: 422 });
        }

        const updated = await sql`
            UPDATE users SET avatar = ${avatarUrl}, updated_at = NOW()
            WHERE id = ${authUser.id}
            RETURNING id, name, email, role, avatar
        `;

        return NextResponse.json({ status: 'success', data: updated[0] });
    } catch (error: any) {
        console.error('POST /api/student/profile/avatar error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
