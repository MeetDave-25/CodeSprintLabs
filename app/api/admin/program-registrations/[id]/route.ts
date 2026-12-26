import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureProgramsSchema } from '@/lib/programs';
import { addToLms } from '@/lib/lms';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/program-registrations/[id]  { action: 'approve' | 'reject' }
 * Approving also adds the person to the program in the LMS (when the program has an LMS link).
 * Approving again is safe: it returns a fresh link if they still have to set a password.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        const { action } = await request.json().catch(() => ({}));
        if (action !== 'approve' && action !== 'reject') return NextResponse.json({ message: 'Invalid request' }, { status: 422 });

        await ensureProgramsSchema();
        const id = String(params.id);
        const [reg] = await sql`
            SELECT r.*, p."lmsUrl", p.type AS "currentType"
            FROM program_registrations r LEFT JOIN programs p ON p.id = r."programId"
            WHERE r.id::text = ${id} LIMIT 1
        `;
        if (!reg) return NextResponse.json({ message: 'Registration not found' }, { status: 404 });

        if (action === 'reject') {
            // Someone already in the LMS is removed there, not here, so the two never disagree.
            const done = await sql`
                UPDATE program_registrations SET status = 'rejected' WHERE id::text = ${id} AND "lmsAddedAt" IS NULL RETURNING id
            `;
            if (done.length === 0) return NextResponse.json({ message: 'This person is already in the LMS. Remove them there, under Learners.' }, { status: 409 });
            return NextResponse.json({ status: 'success', data: { status: 'rejected' } });
        }

        const lms = reg.lmsUrl ? await addToLms(reg.lmsUrl, reg as any, (reg.currentType || reg.programType) === 'fdp') : null;
        // Not added = not approved, so nobody is told they are in when they are not.
        if (lms && !lms.ok) return NextResponse.json({ message: lms.message }, { status: lms.status });
        const [saved] = await sql`
            UPDATE program_registrations
            SET status = 'approved', "lmsAddedAt" = CASE WHEN ${!!lms} THEN COALESCE("lmsAddedAt", NOW()) ELSE "lmsAddedAt" END
            WHERE id::text = ${id} RETURNING status, "lmsAddedAt"
        `;
        return NextResponse.json(
            { status: 'success', data: { ...saved, lms: lms && { openUrl: lms.openUrl, setupUrl: lms.setupUrl, published: lms.published } } },
            { headers: { 'Cache-Control': 'no-store' } },
        );
    } catch (error: any) {
        console.error('POST /api/admin/program-registrations/[id] error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
