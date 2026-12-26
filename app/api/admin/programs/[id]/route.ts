import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureProgramsSchema, formatProgram, isProgramType, parseLmsUrl } from '@/lib/programs';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        await ensureProgramsSchema();
        const rows = await sql`SELECT * FROM programs WHERE id::text = ${String(params.id)} LIMIT 1`;
        if (!rows || rows.length === 0) return NextResponse.json({ message: 'Program not found' }, { status: 404 });
        return NextResponse.json({ status: 'success', data: formatProgram(rows[0]) });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        await ensureProgramsSchema();
        const b = await request.json().catch(() => ({}));
        const type = isProgramType(b.type) ? b.type : null;
        // Left out of the request = unchanged; empty = remove the link.
        const lms = b.lmsUrl === undefined ? { url: null } : parseLmsUrl(b.lmsUrl);
        if ('error' in lms) return NextResponse.json({ message: lms.error }, { status: 422 });
        const highlights = Array.isArray(b.highlights) ? JSON.stringify(b.highlights) : null;

        const updated = await sql`
            UPDATE programs SET
                type = COALESCE(${type}, type),
                title = COALESCE(${b.title ?? null}, title),
                description = COALESCE(${b.description ?? null}, description),
                "trainer" = COALESCE(${b.trainer ?? null}, "trainer"),
                mode = COALESCE(${b.mode ?? null}, mode),
                location = COALESCE(${b.location ?? null}, location),
                "startDate" = COALESCE(${b.startDate ?? null}, "startDate"),
                duration = COALESCE(${b.duration ?? null}, duration),
                fee = COALESCE(${b.fee ?? null}, fee),
                seats = COALESCE(${b.seats ?? null}, seats),
                image = COALESCE(${b.image ?? null}, image),
                highlights = COALESCE(${highlights}::jsonb, highlights),
                "lmsUrl" = COALESCE(${lms.url}, "lmsUrl"),
                "isActive" = COALESCE(${b.isActive ?? null}, "isActive"),
                "isFeatured" = COALESCE(${b.isFeatured ?? null}, "isFeatured"),
                "order" = COALESCE(${b.order ?? null}, "order"),
                updated_at = NOW()
            WHERE id::text = ${String(params.id)}
            RETURNING *
        `;
        if (!updated || updated.length === 0) return NextResponse.json({ message: 'Program not found' }, { status: 404 });
        return NextResponse.json({ status: 'success', data: formatProgram(updated[0]) });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        await ensureProgramsSchema();
        await sql`DELETE FROM program_registrations WHERE "programId"::text = ${String(params.id)}`;
        await sql`DELETE FROM programs WHERE id::text = ${String(params.id)}`;
        return NextResponse.json({ status: 'success', message: 'Program deleted' });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
