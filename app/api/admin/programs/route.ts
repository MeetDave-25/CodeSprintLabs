import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureProgramsSchema, formatProgram, isProgramType, parseLmsUrl } from '@/lib/programs';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/admin/programs?type=&status=&search=
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        await ensureProgramsSchema();
        const { searchParams } = new URL(request.url);
        const type = searchParams.get('type');
        const status = searchParams.get('status');
        const search = (searchParams.get('search') || '').trim().toLowerCase();

        let rows = await sql`SELECT * FROM programs ORDER BY "order" ASC, id DESC`;
        if (isProgramType(type)) rows = rows.filter((r: any) => r.type === type);
        if (status === 'active') rows = rows.filter((r: any) => r.isActive);
        else if (status === 'inactive') rows = rows.filter((r: any) => !r.isActive);
        if (search) rows = rows.filter((r: any) => [r.title, r.trainer].some((v) => String(v || '').toLowerCase().includes(search)));

        return NextResponse.json({ status: 'success', data: rows.map(formatProgram) });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

// POST /api/admin/programs
export async function POST(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        await ensureProgramsSchema();
        const b = await request.json().catch(() => ({}));
        const type = isProgramType(b.type) ? b.type : 'workshop';
        if (!b.title || !String(b.title).trim()) {
            return NextResponse.json({ message: 'Title is required' }, { status: 422 });
        }
        const lms = parseLmsUrl(b.lmsUrl);
        if ('error' in lms) return NextResponse.json({ message: lms.error }, { status: 422 });
        const highlights = Array.isArray(b.highlights) ? b.highlights : [];

        const result = await sql`
            INSERT INTO programs (type, title, description, "trainer", mode, location, "startDate", duration, fee, seats, image, highlights, "lmsUrl", "isActive", "isFeatured", "order", created_at, updated_at)
            VALUES (
                ${type}, ${String(b.title).trim()}, ${b.description || null}, ${b.trainer || null}, ${b.mode || null},
                ${b.location || null}, ${b.startDate || null}, ${b.duration || null}, ${b.fee || null},
                ${b.seats ?? null}, ${b.image || null}, ${JSON.stringify(highlights)}::jsonb, ${lms.url || null},
                ${b.isActive !== false}, ${b.isFeatured === true}, ${b.order ?? 0}, NOW(), NOW()
            )
            RETURNING *
        `;
        return NextResponse.json({ status: 'success', data: formatProgram(result[0]) }, { status: 201 });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
