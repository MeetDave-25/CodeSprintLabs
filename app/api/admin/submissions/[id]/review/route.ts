import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { formatSubmission } from '@/lib/data-formatters';
import { notifyUser } from '@/lib/notify';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PUT(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    try {
        const id = params.id;
        const body = await request.json().catch(() => ({}));
        const { status, feedback = null, points = null } = body;

        if (!status || !['approved', 'rejected'].includes(status)) {
            return NextResponse.json(
                { message: 'Status must be approved or rejected' },
                { status: 422 }
            );
        }

        const existing = await sql`
            SELECT * FROM submissions WHERE id::text = ${String(id)} LIMIT 1
        `;

        if (!existing || existing.length === 0) {
            return NextResponse.json({ message: 'Submission not found' }, { status: 404 });
        }

        const sub = existing[0];
        const wasApproved = sub.status === 'approved';

        let awardedPoints = 0;
        if (status === 'approved') {
            const taskRows = await sql`SELECT points FROM tasks WHERE id::text = ${String(sub.taskId ?? '')} LIMIT 1`;
            const maxPoints = Number(taskRows[0]?.points) || 100;
            awardedPoints = points === null || points === '' ? maxPoints : Number(points);
            if (!Number.isInteger(awardedPoints) || awardedPoints < 0 || awardedPoints > maxPoints) {
                return NextResponse.json({ message: `Marks must be a whole number from 0 to ${maxPoints}.` }, { status: 422 });
            }
        }

        // One statement, so the submission and the student's totals can never disagree. Totals move
        // by the difference from what this submission counted for before (0 unless it was approved).
        const updated = await sql`
            WITH old AS (
                SELECT id, "studentId",
                       CASE WHEN status = 'approved' THEN COALESCE("pointsAwarded", 0) ELSE 0 END AS pts,
                       CASE WHEN status = 'approved' THEN 1 ELSE 0 END AS done
                FROM submissions WHERE id::text = ${String(id)} FOR UPDATE
            ), upd AS (
                UPDATE submissions s SET
                    status = ${status}::text,
                    feedback = ${feedback}::text,
                    "pointsAwarded" = ${awardedPoints}::int,
                    "reviewedBy" = ${String(authUser.id)}::text,
                    "reviewedAt" = NOW(),
                    updated_at = NOW()
                FROM old WHERE s.id = old.id
                RETURNING s.*
            ), totals AS (
                UPDATE users u SET
                    "totalPoints" = GREATEST(0, COALESCE(u."totalPoints", 0) + ${awardedPoints}::int - old.pts),
                    "tasksCompleted" = GREATEST(0, COALESCE(u."tasksCompleted", 0) + ${status === 'approved' ? 1 : 0}::int - old.done),
                    updated_at = NOW()
                FROM old WHERE u.id::text = old."studentId"::text
                RETURNING u.id
            )
            SELECT * FROM upd
        `;
        const marksEdited = wasApproved && status === 'approved';
        const unchanged = marksEdited
            && Number(sub.pointsAwarded) === awardedPoints && (sub.feedback || '') === (feedback || '');

        // Notify student (bell + phone)
        if (sub.studentId && !unchanged) {
            await notifyUser({
                userId: sub.studentId,
                title: marksEdited ? 'Marks updated' : status === 'approved' ? 'Task approved ✅' : 'Task needs changes',
                message: marksEdited
                    ? `Your marks for "${sub.taskTitle || 'a task'}" are now ${awardedPoints}.`
                    : status === 'approved'
                    ? `Great job! "${sub.taskTitle || 'Your task'}" is approved. You got ${awardedPoints} marks.`
                    : 'Your submission requires changes: ' + (feedback || 'check the details on your tasks page.'),
                type: 'submission',
                link: '/student/tasks',
                tag: `submission-${sub.id}`,
            });
        }

        return NextResponse.json({
            status: 'success',
            message: 'Submission reviewed successfully',
            data: formatSubmission(updated[0]),
            submission: formatSubmission(updated[0]),
        });
    } catch (error: any) {
        console.error('API /admin/submissions/[id]/review PUT error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to review submission: ' + publicError(error) },
            { status: 500 }
        );
    }
}

