import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureProgramsSchema } from '@/lib/programs';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/admin/program-registrations?programId=&type=
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        await ensureProgramsSchema();
        const { searchParams } = new URL(request.url);
        const programId = searchParams.get('programId');
        const type = searchParams.get('type');

        const rows = await sql`
            SELECT * FROM program_registrations
            WHERE (${programId}::text IS NULL OR "programId"::text = ${programId}::text)
              AND (${type}::text IS NULL OR "programType" = ${type}::text)
            ORDER BY created_at DESC
        `;
        return NextResponse.json({ status: 'success', data: rows.map((r: any) => ({ ...r, id: String(r.id) })) });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
