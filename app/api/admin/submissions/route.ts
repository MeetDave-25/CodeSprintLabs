import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { formatSubmission } from '@/lib/data-formatters';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    try {
        const { searchParams } = new URL(request.url);
        const status = searchParams.get('status');
        const studentId = searchParams.get('studentId');

        await ensureInternshipProjectsSchema();
        // Each submission with its task's internship and (if any) project team.
        const rows = await sql`
            SELECT s.*,
                   COALESCE(NULLIF(s."taskTitle", ''), t.title) AS "taskTitle",
                   COALESCE(u.email, '') AS "studentEmail",
                   i.title AS "internshipTitle",
                   t.points AS "taskPoints",
                   t."projectId", ip.title AS "projectTitle"
            FROM submissions s
            LEFT JOIN tasks t ON t.id::text = s."taskId"
            LEFT JOIN internships i ON i.id::text = t."internshipId"::text
            LEFT JOIN internship_projects ip ON ip.id = t."projectId"
            LEFT JOIN users u ON u.id::text = s."studentId"
            WHERE (${status}::text IS NULL OR s.status = ${status})
              AND (${studentId}::text IS NULL OR s."studentId" = ${studentId})
            ORDER BY s."submittedAt" DESC, s.created_at DESC
        `;

        const submissions = (rows || []).map(formatSubmission);

        return NextResponse.json({
            submissions,
            data: submissions,
        });
    } catch (error: any) {
        console.error('API /admin/submissions GET error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to fetch submissions: ' + publicError(error) },
            { status: 500 }
        );
    }
}

