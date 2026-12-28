import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { PUBLIC_CACHE } from '@/lib/public-cache';
import { ensureProgramsSchema, formatProgram } from '@/lib/programs';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/programs/[id]  (public detail)
export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        await ensureProgramsSchema();
        const rows = await sql`
            SELECT * FROM programs WHERE id::text = ${String(params.id)} AND "isActive" = true LIMIT 1
        `;
        if (!rows || rows.length === 0) {
            return NextResponse.json({ message: 'Program not found' }, { status: 404 });
        }
        return NextResponse.json({ status: 'success', data: formatProgram(rows[0]) }, { headers: PUBLIC_CACHE });
    } catch (error: any) {
        console.error('GET /api/programs/[id] error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
