import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const rows = await sql`
            SELECT
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE "isActive" = true)::int AS active,
                COUNT(*) FILTER (WHERE "isActive" = false)::int AS inactive
            FROM team_members
        `;
        const r = rows[0] || {};
        return NextResponse.json({ total: r.total || 0, active: r.active || 0, inactive: r.inactive || 0 });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
