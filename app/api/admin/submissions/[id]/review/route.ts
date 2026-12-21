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
        const authUser = await getAuthUser();
        const body = await request.json().catch(() => ({}));
        const { status, feedback = null, points = null } = body;

        if (!status || !['approved', 'rejected'].includes(status)) {
            return NextResponse.json(
                { message: 'Status must be approved or rejected' },
                { status: 422 }
            );
        }

        const existing = await sql`
            SELECT * FROM submissions WHERE id = ${id} LIMIT 1
        `;

        if (!existing || existing.length === 0) {
            return NextResponse.json({ message: 'Submission not found' }, { status: 404 });
        }

        const sub = existing[0];
        const isAlreadyApproved = sub.status === 'approved';

        // Find associated task points if not explicitly specified
        let awardedPoints = 0;
        if (status === 'approved') {
            if (points !== null && points !== undefined) {
                awardedPoints = Number(points) || 0;
            } else if (sub.taskId) {
                const taskRows = await sql`
                    SELECT points FROM tasks WHERE id = ${sub.taskId} LIMIT 1
                `;
                awardedPoints = Number(taskRows[0]?.points) || 10;
            } else {
                awardedPoints = 10;
            }
        }

        // Update submission
        const updated = await sql`
            UPDATE submissions
            SET
                status = ${status},
                feedback = ${feedback},
                "pointsAwarded" = ${awardedPoints},
                "reviewedBy" = ${authUser ? String(authUser.id) : null},
                "reviewedAt" = NOW(),
                updated_at = NOW()
            WHERE id = ${id}
            RETURNING *
        `;

        // If newly approved, increment student points and tasksCompleted
        if (status === 'approved' && !isAlreadyApproved && sub.studentId) {
            await sql`
                UPDATE users
                SET
                    "totalPoints" = "totalPoints" + ${awardedPoints},
                    "tasksCompleted" = "tasksCompleted" + 1,
                    updated_at = NOW()
                WHERE id = ${sub.studentId}
            `;
        }

        // Notify student (bell + phone)
        if (sub.studentId) {
            await notifyUser({
                userId: sub.studentId,
                title: status === 'approved' ? 'Task approved ✅' : 'Task needs changes',
                message: status === 'approved'
                    ? 'Great job! Your submission has been approved and points awarded.'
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

