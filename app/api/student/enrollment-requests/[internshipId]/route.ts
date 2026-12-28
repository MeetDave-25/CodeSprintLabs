import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { validateApplicant } from '@/lib/applicant-profile';
import { ensureApplicantColumns } from '@/lib/applicant-schema';
import { notifyAdmins, notifyUser } from '@/lib/notify';
import { freeInternshipsOpen, takesApplications } from '@/lib/enrollment-window';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/student/enrollment-requests/[internshipId] - request enrollment
export async function POST(
    request: NextRequest,
    { params }: { params: { internshipId: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }


        const internshipId = params.internshipId;

        // Check internship exists
        const internships = await sql`SELECT id, title, price, "isActive", "maxStudents" FROM internships WHERE id::text = ${String(internshipId)} LIMIT 1`;
        if (!internships || internships.length === 0) {
            return NextResponse.json({ message: 'Internship not found' }, { status: 404 });
        }

        const internship = internships[0];
        if (!internship.isActive) {
            return NextResponse.json({ message: 'This internship is no longer accepting applications' }, { status: 400 });
        }

        // Check already applied. A rejected or withdrawn application does not block a new one:
        // the student may apply again (the old request stays as history, with its letters).
        const existing = await sql`
            SELECT id, status FROM enrollment_requests
            WHERE "userId"::text = ${String(authUser.id)} AND "internshipId"::text = ${String(internshipId)}
              AND status NOT IN ('rejected', 'withdrawn')
            ORDER BY created_at DESC
            LIMIT 1
        `;

        if (existing && existing.length > 0) {
            const st = existing[0].status;
            const message =
                st === 'pending' ? 'You already have a pending request for this internship. Please wait for the admin to review it.'
                    : ['approved', 'completion_requested', 'completed'].includes(st) ? 'You are already enrolled in this internship.'
                        : `You already have a ${st} application for this internship`;
            return NextResponse.json({ message }, { status: 400 });
        }

        if (!takesApplications(internship.price, await freeInternshipsOpen())) {
            return NextResponse.json({
                code: 'FREE_PERIOD_OVER',
                message: 'The free internship period is over. If you still want to take this internship, please contact our admin.',
            }, { status: 403 });
        }

        const body = await request.json().catch(() => ({}));
        const coverLetter = typeof body.coverLetter === 'string' ? body.coverLetter.slice(0, 5000) : null;

        // Resume: the profile resume (uploaded file or link), or a link sent directly.
        let resumePath: string | null = null;
        let resumeOriginalName: string | null = null;
        let resumeGoogleDriveUrl: string | null =
            typeof body.resumeGoogleDriveUrl === 'string' && /^https:\/\/\S+$/i.test(body.resumeGoogleDriveUrl)
                ? body.resumeGoogleDriveUrl.slice(0, 500)
                : null;
        if (body.useProfileResume) {
            const u = await sql`
                SELECT "resumePath", "resumeOriginalName", "resumeGoogleDriveUrl"
                FROM users WHERE id::text = ${String(authUser.id)} LIMIT 1
            `;
            if (u[0]?.resumePath) {
                resumePath = u[0].resumePath;
                resumeOriginalName = u[0].resumeOriginalName || null;
                resumeGoogleDriveUrl = null;
            } else if (u[0]?.resumeGoogleDriveUrl) {
                resumeGoogleDriveUrl = u[0].resumeGoogleDriveUrl;
            }
        }

        const { value: a, errors } = validateApplicant(body.applicant ?? {});
        if (Object.keys(errors).length) {
            return NextResponse.json(
                { message: Object.values(errors)[0], errors },
                { status: 422 }
            );
        }
        const isStudent = a.applicantType === 'student';
        const isPro = a.applicantType === 'professional';
        const orNull = (v: string, when = true) => (when && v ? v : null);

        await ensureApplicantColumns();
        const result = await sql`
            INSERT INTO enrollment_requests (
                "userId", "internshipId", status,
                "resumeGoogleDriveUrl", "resumePath", "resumeOriginalName", "coverLetter",
                "applicantType", "studentPhone", "studentCity",
                "studentCollegeName", "studentUniversity", "studentCourse", "studentYear", "studentEnrollmentNumber",
                "organizationName", "industry", "designation",
                "experienceYears", "skillsSummary", "portfolioUrl",
                created_at, updated_at
            )
            VALUES (
                ${String(authUser.id)}, ${String(internshipId)}, 'pending',
                ${resumeGoogleDriveUrl}, ${resumePath}, ${resumeOriginalName}, ${coverLetter || null},
                ${a.applicantType}, ${a.phone}, ${orNull(a.city)},
                ${orNull(a.collegeName, isStudent)}, ${orNull(a.university, isStudent)}, ${orNull(a.course, isStudent)},
                ${orNull(a.studyYear, isStudent)}, ${orNull(a.enrollmentNumber, isStudent)},
                ${orNull(a.organizationName, isPro)}, ${orNull(a.industry, isPro)}, ${orNull(a.designation, isPro)},
                ${orNull(a.experience, !isStudent)},
                ${orNull(a.skills, a.applicantType === 'freelancer')}, ${orNull(a.portfolioUrl, a.applicantType === 'freelancer')},
                NOW(), NOW()
            )
            RETURNING *
        `;

        // Fill gaps in the student's profile so later forms are pre-filled; never overwrite existing values.
        await sql`
            UPDATE users SET
                phone = COALESCE(NULLIF(phone, ''), ${a.phone}),
                city = COALESCE(NULLIF(city, ''), ${orNull(a.city)}),
                "collegeName" = COALESCE(NULLIF("collegeName", ''), ${orNull(a.collegeName, isStudent)}),
                course = COALESCE(NULLIF(course, ''), ${orNull(a.course, isStudent)}),
                "enrollmentNumber" = COALESCE(NULLIF("enrollmentNumber", ''), ${orNull(a.enrollmentNumber, isStudent)}),
                updated_at = NOW()
            WHERE id::text = ${String(authUser.id)}
        `;

        // Confirm to the student and alert admins (bell + phone).
        await Promise.all([
            notifyUser({
                userId: authUser.id,
                title: 'Application received ✅',
                message: `We've received your application for ${internship.title}. We'll notify you as soon as it's reviewed.`,
                type: 'enrollment',
                link: `/internships/${internshipId}`,
                tag: `enrollment-${result[0]?.id}`,
            }),
            notifyAdmins({
                title: 'New internship application',
                message: `${authUser.name || 'A student'} applied for ${internship.title}.`,
                type: 'enrollment',
                link: '/admin/enrollment-requests',
            }),
        ]);

        return NextResponse.json(
            { status: 'success', message: 'Enrollment request submitted successfully', data: result[0] },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('POST /api/student/enrollment-requests error:', error);
        return NextResponse.json({
            message: publicError(error),
            detail: error?.detail || null,
        }, { status: 500 });
    }
}

// DELETE /api/student/enrollment-requests/[internshipId] - cancel my own application while it is still pending
export async function DELETE(
    _request: NextRequest,
    { params }: { params: { internshipId: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const removed = await sql`
            DELETE FROM enrollment_requests
            WHERE "userId"::text = ${String(authUser.id)} AND "internshipId"::text = ${String(params.internshipId)}
              AND status = 'pending'
            RETURNING id
        `;
        if (removed.length === 0) {
            return NextResponse.json({ message: 'This application was already reviewed or cancelled. Refresh the page to see its status.' }, { status: 409 });
        }
        return NextResponse.json({ status: 'success', message: 'Application cancelled' });
    } catch (error: any) {
        console.error('DELETE /api/student/enrollment-requests error:', error);
        return NextResponse.json({ message: publicError(error) }, { status: 500 });
    }
}
