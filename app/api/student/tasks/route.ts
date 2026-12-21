import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const source = searchParams.get('source'); // 'internship' | 'course'

        // Get student's enrolled internship IDs (userId stored as TEXT)
        await ensureInternshipProjectsSchema();
        const enrollments = await sql`
            SELECT "internshipId" FROM enrollment_requests
            WHERE "userId"::text = ${String(authUser.id)} AND status = 'approved'
        `;
        const internshipIds = enrollments.map((e: any) => String(e.internshipId));

        let tasks: any[] = [];

        if ((!source || source === 'internship') && internshipIds.length > 0) {
            const internshipTasks = await sql`
                SELECT t.*, i.title as "internshipTitle", ip.title as "projectTitle",
                       sub.id as "submissionId", sub.status as "submissionStatus",
                       sub.feedback, sub."pointsAwarded", sub."submittedAt"
                FROM tasks t
                LEFT JOIN internships i ON i.id::text = t."internshipId"::text
                LEFT JOIN internship_projects ip ON ip.id = t."projectId"
                LEFT JOIN LATERAL (
                    SELECT s.id, s.status, s.feedback, s."pointsAwarded", s."submittedAt" FROM submissions s
                    WHERE s."taskId" = t.id::text AND s."studentId" = ${String(authUser.id)}
                    ORDER BY s."submittedAt" DESC NULLS LAST, s.created_at DESC
                    LIMIT 1
                ) sub ON true
                WHERE t."internshipId"::text = ANY(${internshipIds})
                AND t."isActive" = true
                AND (t."projectId" IS NULL OR EXISTS (SELECT 1 FROM internship_project_members pm WHERE pm."projectId" = t."projectId" AND pm."userId" = ${String(authUser.id)}))
                ORDER BY t."dayNumber" ASC NULLS LAST, t.id ASC
            `;
            tasks = [...tasks, ...internshipTasks.map((t: any) => ({ ...t, source: 'internship' }))];
        }

        return NextResponse.json({ status: 'success', tasks, data: tasks });
    } catch (error: any) {
        console.error('GET /api/student/tasks error:', error);
        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

