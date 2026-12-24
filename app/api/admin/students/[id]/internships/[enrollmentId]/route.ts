import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { notifyUser } from '@/lib/notify';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Removes a student from an internship: deletes the enrollment and their team memberships
 * for that internship's projects. With ?deleteSubmissions=1, also deletes their own task
 * submissions for it and takes back the points/completed-task count those earned.
 * Team-task submissions are always kept (they belong to the whole team), and so are
 * issued certificates.
 */
export async function DELETE(request: NextRequest, { params }: { params: { id: string; enrollmentId: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        if (!/^\d{1,18}$/.test(params.id) || !/^\d{1,18}$/.test(params.enrollmentId)) {
            return NextResponse.json({ message: 'Enrollment not found' }, { status: 404 });
        }
        const deleteSubmissions = new URL(request.url).searchParams.get('deleteSubmissions') === '1';

        const rows = await sql`
            SELECT e.id, e."internshipId"::text AS "internshipId",
                COALESCE(i.title, e."internshipTitle", 'the internship') AS title
            FROM enrollment_requests e
            LEFT JOIN internships i ON i.id::text = e."internshipId"::text
            WHERE e.id::text = ${params.enrollmentId} AND e."userId"::text = ${params.id}
            LIMIT 1
        `;
        if (rows.length === 0) return NextResponse.json({ message: 'Enrollment not found' }, { status: 404 });
        const { internshipId, title } = rows[0];
        const uid = params.id;

        const queries: any[] = [
            sql`DELETE FROM enrollment_requests WHERE id::text = ${params.enrollmentId} AND "userId"::text = ${uid}`,
            sql`DELETE FROM internship_project_members
                WHERE "userId"::text = ${uid}
                  AND "projectId"::text IN (SELECT id::text FROM internship_projects WHERE "internshipId"::text = ${internshipId})`,
        ];

        let removedPoints = 0;
        let removedTasks = 0;
        if (deleteSubmissions) {
            const own = sql`
                SELECT s.id FROM submissions s
                JOIN tasks t ON t.id::text = s."taskId"::text
                WHERE s."studentId"::text = ${uid} AND t."internshipId"::text = ${internshipId} AND t."projectId" IS NULL
            `;
            const sums = await sql`
                SELECT COALESCE(SUM(s."pointsAwarded") FILTER (WHERE s.status = 'approved'), 0)::int AS points,
                       COUNT(*) FILTER (WHERE s.status = 'approved')::int AS tasks
                FROM submissions s
                JOIN tasks t ON t.id::text = s."taskId"::text
                WHERE s."studentId"::text = ${uid} AND t."internshipId"::text = ${internshipId} AND t."projectId" IS NULL
            `;
            removedPoints = Number(sums[0]?.points) || 0;
            removedTasks = Number(sums[0]?.tasks) || 0;
            queries.push(
                sql`DELETE FROM submissions WHERE id IN (${own})`,
                sql`UPDATE users SET
                        "totalPoints" = GREATEST(0, COALESCE("totalPoints", 0) - ${removedPoints}),
                        "tasksCompleted" = GREATEST(0, COALESCE("tasksCompleted", 0) - ${removedTasks}),
                        updated_at = NOW()
                    WHERE id::text = ${uid}`,
            );
        }
        await sql.transaction(queries);

        await notifyUser({
            userId: uid,
            title: 'Internship update',
            message: `You have been removed from ${title}. Contact us if you think this is a mistake.`,
            type: 'enrollment',
            link: '/student/dashboard',
        });

        return NextResponse.json({
            status: 'success',
            message: `Removed from ${title}`,
            removedPoints,
            removedTasks,
        });
    } catch (error: any) {
        console.error('DELETE /api/admin/students/[id]/internships/[enrollmentId] error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
