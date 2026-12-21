import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const uid = String(authUser.id);
        const enrollment = await sql`
            SELECT * FROM enrollment_requests
            WHERE id::text = ${String(params.id)} AND "userId"::text = ${uid} LIMIT 1
        `;
        if (!enrollment || enrollment.length === 0) {
            return NextResponse.json({ message: 'Enrollment not found' }, { status: 404 });
        }

        const internshipId = String(enrollment[0].internshipId);

        await ensureInternshipProjectsSchema();
        // Next active task (for everyone, or for the student's project team) not yet approved
        const tasks = await sql`
            SELECT t.* FROM tasks t
            WHERE t."internshipId"::text = ${internshipId}
              AND t."isActive" = true
              AND (t."projectId" IS NULL OR EXISTS (SELECT 1 FROM internship_project_members pm WHERE pm."projectId" = t."projectId" AND pm."userId" = ${uid}))
              AND t.id::text NOT IN (
                  SELECT s."taskId"::text FROM submissions s
                  WHERE s."studentId"::text = ${uid} AND s.status = 'approved'
              )
            ORDER BY t."dayNumber" ASC NULLS LAST, t.id ASC
            LIMIT 1
        `;

        return NextResponse.json({
            status: 'success',
            data: tasks.length > 0 ? tasks[0] : null,
        });
    } catch (error: any) {
        console.error('GET /api/student/my-internships/[id]/current-task error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
