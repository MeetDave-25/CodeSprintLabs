import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureProgramsSchema } from '@/lib/programs';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        await ensureProgramsSchema();
        const rows = await sql`
            SELECT
                COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE type = 'workshop')::int AS workshops,
                COUNT(*) FILTER (WHERE type = 'fdp')::int AS fdp,
                COUNT(*) FILTER (WHERE "isActive" = true)::int AS active
            FROM programs
        `;
        const reg = await sql`SELECT COUNT(*)::int AS n FROM program_registrations`;
        const r = rows[0] || {};
        return NextResponse.json({
            total: r.total || 0, workshops: r.workshops || 0, fdp: r.fdp || 0, active: r.active || 0,
            registrations: reg[0]?.n || 0,
        });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
