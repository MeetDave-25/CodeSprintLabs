import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { planEnrollmentDates } from '@/lib/internship-timeline';
import { ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import { notifyUser } from '@/lib/notify';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }


        const rows = await sql`
            SELECT e.*, i.duration as "internshipDuration", i.title as "internshipTitle",
                i."startDate" as "internshipStartDate", i."endDate" as "internshipEndDate"
            FROM enrollment_requests e
            LEFT JOIN internships i ON i.id::text = e."internshipId"::text
            WHERE e.id = ${params.id} LIMIT 1
        `;
        if (!rows || rows.length === 0) {
            return NextResponse.json({ message: 'Enrollment request not found' }, { status: 404 });
        }

        const enrollment = rows[0];
        if (enrollment.status !== 'pending') {
            return NextResponse.json({ message: `This request has already been ${enrollment.status}` }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const note = body.note || '';

        // Start today (or on the internship start date); end on the internship's End Date if set.
        await ensureLifecycleSchema();
        const { startDate, endDate } = planEnrollmentDates(new Date(), {
            startDate: enrollment.internshipStartDate,
            endDate: enrollment.internshipEndDate,
            duration: enrollment.internshipDuration || enrollment.duration,
        });

        const updated = await sql`
            UPDATE enrollment_requests SET
                status = 'approved',
                "approvedBy" = ${String(authUser.id)},
                "approvedAt" = NOW(),
                "adminNote" = ${note},
                "startDate" = ${startDate.toISOString()},
                "endDate" = ${endDate.toISOString()},
                "plannedEndDate" = ${endDate.toISOString()},
                "mouGenerated" = true,
                "offerLetterGenerated" = true,
                updated_at = NOW()
            WHERE id = ${params.id}
            RETURNING *
        `;

        // Notify student (bell + phone)
        await notifyUser({
            userId: enrollment.userId,
            title: 'Application approved 🎉',
            message: `You're in${enrollment.internshipTitle ? ` for ${enrollment.internshipTitle}` : ''}! Your Offer Letter and MOU are ready to download.`,
            type: 'enrollment',
            link: '/student/documents',
            tag: `enrollment-${enrollment.id}`,
        });

        return NextResponse.json({
            status: 'success',
            message: 'Enrollment approved successfully. MOU and Offer Letter are now available.',
            data: updated[0],
        });
    } catch (error: any) {
        console.error('POST /api/admin/enrollment-requests/[id]/approve error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

