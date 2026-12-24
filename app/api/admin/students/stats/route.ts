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

        const [total, active, extra] = await Promise.all([
            sql`SELECT COUNT(*) as count FROM users WHERE role = 'student'`,
            sql`SELECT COUNT(*) as count FROM users WHERE role = 'student' AND status = 'active'`,
            sql`SELECT COUNT(*) FILTER (WHERE status = 'inactive') AS inactive,
                       COUNT(*) FILTER (WHERE status = 'blocked') AS "blockedOnly",
                       COALESCE(ROUND(AVG("totalPoints")), 0) AS "avgPoints"
                FROM users WHERE role = 'student'`,
        ]);

        return NextResponse.json({
            status: 'success',
            data: {
                total: Number(total[0]?.count) || 0,
                active: Number(active[0]?.count) || 0,
                // Kept for older callers: everyone not active.
                notActive: (Number(total[0]?.count) || 0) - (Number(active[0]?.count) || 0),
                inactive: Number(extra[0]?.inactive) || 0,
                blocked: Number(extra[0]?.blockedOnly) || 0,
                avgPoints: Number(extra[0]?.avgPoints) || 0,
            },
        });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

