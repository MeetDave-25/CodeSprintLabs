import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureProgramsSchema, formatProgram } from '@/lib/programs';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        await ensureProgramsSchema();
        const updated = await sql`
            UPDATE programs SET "isActive" = NOT "isActive", updated_at = NOW()
            WHERE id::text = ${String(params.id)} RETURNING *
        `;
        if (!updated || updated.length === 0) return NextResponse.json({ message: 'Program not found' }, { status: 404 });
        return NextResponse.json({ status: 'success', data: formatProgram(updated[0]) });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
