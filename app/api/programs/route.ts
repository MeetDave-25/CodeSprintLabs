import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { PUBLIC_CACHE } from '@/lib/public-cache';
import { ensureProgramsSchema, formatProgram, isProgramType } from '@/lib/programs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/programs?type=workshop|fdp  (public: active programs only)
export async function GET(request: NextRequest) {
    try {
        await ensureProgramsSchema();
        const { searchParams } = new URL(request.url);
        const type = searchParams.get('type');

        const rows = await sql`
            SELECT * FROM programs
            WHERE "isActive" = true
              AND (${isProgramType(type) ? type : null}::text IS NULL OR type = ${isProgramType(type) ? type : null}::text)
            ORDER BY "order" ASC, "startDate" ASC NULLS LAST, id DESC
        `;

        return NextResponse.json({ status: 'success', data: rows.map(formatProgram) }, { headers: PUBLIC_CACHE });
    } catch (error: any) {
        console.error('GET /api/programs error:', error);
        return NextResponse.json({ status: 'success', data: [] });
    }
}
