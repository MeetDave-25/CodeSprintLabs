import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EDITABLE = ['approved', 'completion_requested', 'completed'];

/** Accepts "YYYY-MM-DD" (or any ISO string) and returns a Date at UTC midnight, or null. */
function parseDay(v: unknown): Date | null {
    if (typeof v !== 'string' || !v.trim()) return null;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim());
    if (!m) return null;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * PATCH { startDate?, endDate } — change one student's own internship period.
 * For a running internship the new end becomes the schedule ("plannedEndDate"),
 * which drives their timeline, the 50% rule and their documents. For a completed
 * one it corrects the recorded end date shown on the certificate.
 */
export async function PATCH(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const endDate = parseDay(body.endDate);
        if (!endDate) {
            return NextResponse.json({ message: 'Please choose a valid end date.' }, { status: 422 });
        }
        const newStart = body.startDate !== undefined ? parseDay(body.startDate) : null;
        if (body.startDate !== undefined && body.startDate !== null && body.startDate !== '' && !newStart) {
            return NextResponse.json({ message: 'Please choose a valid start date.' }, { status: 422 });
        }

        await ensureLifecycleSchema();
        const rows = await sql`
            SELECT id, status, "startDate", "approvedAt", created_at
            FROM enrollment_requests WHERE id = ${params.id} LIMIT 1
        `;
        if (!rows.length) {
            return NextResponse.json({ message: 'Enrollment not found' }, { status: 404 });
        }
        const e = rows[0];
        if (!EDITABLE.includes(e.status)) {
            return NextResponse.json(
                { message: `Dates can only be changed for approved students (this one is ${e.status}).` },
                { status: 409 }
            );
        }

        const startRaw = newStart || e.startDate || e.approvedAt || e.created_at;
        const start = startRaw ? new Date(startRaw) : null;
        if (start && endDate.getTime() <= new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate())).getTime()) {
            return NextResponse.json({ message: 'The end date must be after the start date.' }, { status: 422 });
        }

        const startIso = newStart ? newStart.toISOString() : null;
        const endIso = endDate.toISOString();
        const updated = e.status === 'completed'
            ? await sql`
                UPDATE enrollment_requests SET
                    "startDate" = COALESCE(${startIso}::timestamp, "startDate"),
                    "endDate" = ${endIso}::timestamp,
                    updated_at = NOW()
                WHERE id = ${params.id}
                RETURNING id, status, "startDate", "endDate", "plannedEndDate"
            `
            : await sql`
                UPDATE enrollment_requests SET
                    "startDate" = COALESCE(${startIso}::timestamp, "startDate"),
                    "endDate" = ${endIso}::timestamp,
                    "plannedEndDate" = ${endIso}::timestamp,
                    updated_at = NOW()
                WHERE id = ${params.id}
                RETURNING id, status, "startDate", "endDate", "plannedEndDate"
            `;

        return NextResponse.json({ message: 'Dates updated', enrollment: updated[0] });
    } catch (error: any) {
        console.error('PATCH /api/admin/enrollment-requests/[id]/dates error:', error);
        return NextResponse.json({ message: 'Failed to update dates' }, { status: 500 });
    }
}
