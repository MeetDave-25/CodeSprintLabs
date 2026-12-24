import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { planEnrollmentDates } from '@/lib/internship-timeline';
import { ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import { notifyUser } from '@/lib/notify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Admin adds a student to an internship directly (approved, with dates, Offer Letter and MOU),
 * the same result as approving an application. A pending or withdrawn application for the
 * same internship is approved/re-activated instead of creating a duplicate.
 */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        if (!/^\d{1,18}$/.test(params.id)) return NextResponse.json({ message: 'Student not found' }, { status: 404 });

        const body = await request.json().catch(() => ({}));
        const internshipId = String(body.internshipId || '');
        if (!/^\d{1,18}$/.test(internshipId)) {
            return NextResponse.json({ message: 'Choose an internship' }, { status: 422 });
        }

        const [students, internships] = await Promise.all([
            sql`SELECT id, name, email, phone, city, "collegeName", course, "enrollmentNumber", "rollNumber"
                FROM users WHERE id::text = ${params.id} AND role = 'student' LIMIT 1`,
            sql`SELECT id, title, domain, duration, "startDate", "endDate"
                FROM internships WHERE id::text = ${internshipId} LIMIT 1`,
        ]);
        if (students.length === 0) return NextResponse.json({ message: 'Student not found' }, { status: 404 });
        if (internships.length === 0) return NextResponse.json({ message: 'Internship not found' }, { status: 404 });
        const s = students[0];
        const i = internships[0];

        const existing = await sql`
            SELECT id, status FROM enrollment_requests
            WHERE "userId"::text = ${params.id} AND "internshipId"::text = ${internshipId} AND status <> 'rejected'
            ORDER BY created_at DESC LIMIT 1
        `;
        if (existing.length > 0 && ['approved', 'completion_requested', 'completed'].includes(existing[0].status)) {
            return NextResponse.json({ message: `${s.name} is already in ${i.title}.` }, { status: 400 });
        }

        await ensureLifecycleSchema();
        const { startDate, endDate } = planEnrollmentDates(new Date(), {
            startDate: i.startDate,
            endDate: i.endDate,
            duration: i.duration,
        });
        const adminId = String(authUser.id);

        let row;
        if (existing.length > 0) {
            // Pending or withdrawn application: approve / re-activate it.
            row = (await sql`
                UPDATE enrollment_requests SET
                    status = 'approved', "approvedBy" = ${adminId}, "approvedAt" = NOW(),
                    "adminNote" = 'Added by admin',
                    "startDate" = ${startDate.toISOString()}, "endDate" = ${endDate.toISOString()},
                    "plannedEndDate" = ${endDate.toISOString()},
                    "mouGenerated" = true, "offerLetterGenerated" = true,
                    "withdrawalRequested" = false, "withdrawalStatus" = 'not_requested', "withdrawalReason" = NULL,
                    updated_at = NOW()
                WHERE id = ${existing[0].id}
                RETURNING id
            `)[0];
        } else {
            row = (await sql`
                INSERT INTO enrollment_requests (
                    "userId", "internshipId", status, "applicantType",
                    "studentName", "studentEmail", "studentPhone", "studentCity",
                    "studentCollegeName", "studentCourse", "studentEnrollmentNumber", "studentRollNumber",
                    "internshipTitle", "internshipDomain", "internshipDuration",
                    "approvedBy", "approvedAt", "adminNote",
                    "startDate", "endDate", "plannedEndDate", "mouGenerated", "offerLetterGenerated",
                    created_at, updated_at
                ) VALUES (
                    ${params.id}, ${internshipId}, 'approved', 'student',
                    ${s.name}, ${s.email}, ${s.phone || null}, ${s.city || null},
                    ${s.collegeName || null}, ${s.course || null}, ${s.enrollmentNumber || null}, ${s.rollNumber || null},
                    ${i.title}, ${i.domain || null}, ${i.duration || null},
                    ${adminId}, NOW(), 'Added by admin',
                    ${startDate.toISOString()}, ${endDate.toISOString()}, ${endDate.toISOString()}, true, true,
                    NOW(), NOW()
                )
                RETURNING id
            `)[0];
        }

        await notifyUser({
            userId: params.id,
            title: "You've been enrolled 🎉",
            message: `You're in for ${i.title}! Your Offer Letter and MOU are ready to download.`,
            type: 'enrollment',
            link: '/student/documents',
            tag: `enrollment-${row.id}`,
        });

        return NextResponse.json({ status: 'success', message: `${s.name} added to ${i.title}`, enrollmentId: String(row.id) });
    } catch (error: any) {
        console.error('POST /api/admin/students/[id]/internships error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
