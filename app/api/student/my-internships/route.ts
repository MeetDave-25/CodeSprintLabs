import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET student's enrolled internships. Withdrawn ones are left out: their letters stay on the
// Documents page, and the student can apply again from the internship page.
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        await ensureLifecycleSchema();
        const uid = String(authUser.id);

        await ensureInternshipProjectsSchema();
        const rows = await sql`
            SELECT
                e.id as "enrollmentId", e.status as "enrollmentStatus",
                e."startDate", e."endDate", e."approvedAt",
                e."withdrawalStatus", e."withdrawalRequestedAt",
                COALESCE(i.id::text, e."internshipId"::text) AS id,
                COALESCE(i.title, e."internshipTitle", 'Internship no longer available') AS title,
                (i.id IS NULL) AS "internshipRemoved",
                i.description, i."companyName", i.type, i.location,
                i.stipend, i.duration, i.domain,
                (SELECT COUNT(*) FROM tasks t
                    WHERE t."internshipId"::text = e."internshipId"::text AND t."isActive" = true
                      AND (t."projectId" IS NULL OR EXISTS (SELECT 1 FROM internship_project_members pm WHERE pm."projectId" = t."projectId" AND pm."userId" = ${uid})))::int as "totalTasks",
                (SELECT COUNT(DISTINCT s."taskId") FROM submissions s
                    JOIN tasks t2 ON t2.id::text = s."taskId"::text
                    WHERE t2."internshipId"::text = e."internshipId"::text AND t2."isActive" = true
                      AND (t2."projectId" IS NULL OR EXISTS (SELECT 1 FROM internship_project_members pm WHERE pm."projectId" = t2."projectId" AND pm."userId" = ${uid}))
                      AND s."studentId"::text = ${uid}
                      AND s.status = 'approved'
                )::int as "tasksCompleted"
            FROM enrollment_requests e
            LEFT JOIN internships i ON i.id::text = e."internshipId"::text
            WHERE e."userId"::text = ${uid}
              AND e.status IN ('approved', 'completion_requested', 'completed')
            ORDER BY e."approvedAt" DESC NULLS LAST, e.created_at DESC
        `;

        const data = rows.map((r: any) => {
            const progress = r.totalTasks > 0 ? Math.round((r.tasksCompleted / r.totalTasks) * 100) : 0;
            return {
                ...r,
                progress,
                status: progress >= 100 ? 'completed' : 'active',
            };
        });

        return NextResponse.json({ status: 'success', data });
    } catch (error: any) {
        console.error('GET /api/student/my-internships error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
