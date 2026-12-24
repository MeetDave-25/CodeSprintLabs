import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { DOC_STATUSES, ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import { timelineOf } from '@/lib/internship-timeline';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        await ensureLifecycleSchema();
        const uid = String(authUser.id);
        const iid = String(params.id);

        const rows = await sql`
            SELECT
                e.id as "enrollmentId", e.status as "enrollmentStatus",
                e."startDate", e."endDate", e."plannedEndDate", e."approvedAt",
                COALESCE(i.id::text, e."internshipId"::text) AS id,
                COALESCE(i.title, e."internshipTitle", 'Internship no longer available') AS title,
                (i.id IS NULL) AS "internshipRemoved",
                i.description, i."companyName", i.type,
                i.location, i.stipend, i.duration, i.domain
            FROM enrollment_requests e
            LEFT JOIN internships i ON i.id::text = e."internshipId"::text
            WHERE e."userId"::text = ${uid}
              AND e.status = ANY(${DOC_STATUSES})
              AND e."internshipId"::text = ${iid}
            ORDER BY e.created_at DESC
            LIMIT 1
        `;

        if (!rows || rows.length === 0) {
            return NextResponse.json({ message: 'Internship not found or not enrolled' }, { status: 404 });
        }

        await ensureInternshipProjectsSchema();
        const tasks = await sql`
            SELECT t.*, ip.title as "projectTitle", s.id as "submissionId", s.status as "submissionStatus", s."submittedAt", s.feedback, s."pointsAwarded"
            FROM tasks t
            LEFT JOIN LATERAL (
                SELECT id, status, "submittedAt", feedback, "pointsAwarded" FROM submissions
                WHERE "taskId"::text = t.id::text AND "studentId"::text = ${uid}
                ORDER BY "submittedAt" DESC NULLS LAST
                LIMIT 1
            ) s ON true
            LEFT JOIN internship_projects ip ON ip.id = t."projectId"
            WHERE t."internshipId"::text = ${iid} AND t."isActive" = true
              AND (t."projectId" IS NULL OR EXISTS (SELECT 1 FROM internship_project_members pm WHERE pm."projectId" = t."projectId" AND pm."userId" = ${uid}))
            ORDER BY t."dayNumber" ASC NULLS LAST, t.id ASC
        `;

        const mapped = tasks.map((t: any) => ({
            ...t,
            submitted: !!t.submissionId,
            completed: t.submissionStatus === 'approved',
        }));

        return NextResponse.json({
            status: 'success',
            data: {
                ...rows[0],
                tasks: mapped,
                timeline: timelineOf({ ...rows[0], status: rows[0].enrollmentStatus }, rows[0].duration),
            },
        });
    } catch (error: any) {
        console.error('GET /api/student/my-internships/[id] error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
