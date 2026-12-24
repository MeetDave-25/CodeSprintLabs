import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { formatSubmission } from '@/lib/data-formatters';
import { notifyAdmins } from '@/lib/notify';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { isHttpUrl } from '@/lib/safe-url';
import { hit, tooMany } from '@/lib/rate-limit';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const user = await getAuthUser();
        if (!user) {
            return NextResponse.json({ message: 'Unauthenticated.' }, { status: 401 });
        }

        const taskId = params.id;
        if (!/^\d{1,18}$/.test(String(taskId))) {
            return NextResponse.json({ message: 'Task not found' }, { status: 404 });
        }
        const limited = await hit(`submit:${user.id}`, 30, 60 * 60);
        if (!limited.ok) return tooMany(limited.retryAfter, 'submissions');

        await ensureInternshipProjectsSchema();
        const taskRows = await sql`
            SELECT id, title, "projectId" FROM tasks WHERE id = ${taskId} LIMIT 1
        `;

        if (!taskRows || taskRows.length === 0) {
            return NextResponse.json({ message: 'Task not found' }, { status: 404 });
        }

        const task = taskRows[0];

        // Project tasks can only be submitted by members of that project's team.
        if (task.projectId !== null && task.projectId !== undefined) {
            const member = await sql`
                SELECT 1 FROM internship_project_members
                WHERE "projectId" = ${task.projectId} AND "userId" = ${String(user.id)} LIMIT 1
            `;
            if (member.length === 0) {
                return NextResponse.json({ message: 'This task belongs to another project team' }, { status: 403 });
            }
        }

        // Latest earlier submission: pending/approved blocks a new one; rejected may be resubmitted.
        const existing = await sql`
            SELECT id, status FROM submissions
            WHERE "studentId" = ${String(user.id)} AND "taskId" = ${String(taskId)}
            ORDER BY "submittedAt" DESC NULLS LAST, created_at DESC
            LIMIT 1
        `;
        const previous = existing[0];
        if (previous && previous.status !== 'rejected') {
            return NextResponse.json(
                {
                    message: previous.status === 'approved'
                        ? 'This task is already approved.'
                        : 'You already submitted this task. It is waiting for review.',
                },
                { status: 400 }
            );
        }

        let githubLink = '';
        let notes = '';
        let screenshotUrl = null;

        const contentType = request.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
            const body = await request.json().catch(() => ({}));
            githubLink = body.githubLink || '';
            notes = body.notes || '';
            screenshotUrl = body.screenshotUrl || null;
        } else if (contentType.includes('multipart/form-data')) {
            const formData = await request.formData();
            githubLink = String(formData.get('githubLink') || '');
            notes = String(formData.get('notes') || '');
            screenshotUrl = String(formData.get('screenshotUrl') || '');
        }

        // Students often paste "github.com/user/repo" without https:// - add it for them.
        githubLink = withScheme(githubLink);
        screenshotUrl = screenshotUrl ? withScheme(String(screenshotUrl)) : null;
        if (githubLink && !isHttpUrl(githubLink)) {
            return NextResponse.json({ message: 'Please enter a valid link, for example https://github.com/your-name/your-repo' }, { status: 422 });
        }
        if (screenshotUrl && !isHttpUrl(screenshotUrl)) {
            return NextResponse.json({ message: 'Please enter a valid screenshot link' }, { status: 422 });
        }
        notes = String(notes || '').slice(0, 5000);
        if (!githubLink || !githubLink.trim()) {
            return NextResponse.json({ message: 'GitHub link is required' }, { status: 422 });
        }

        const inserted = previous
            ? await sql`
            UPDATE submissions SET
                "githubLink" = ${githubLink.trim()},
                notes = ${notes || null},
                "screenshotUrl" = ${screenshotUrl || null},
                "submittedAt" = NOW(),
                status = 'pending',
                feedback = NULL,
                "reviewedAt" = NULL,
                "reviewedBy" = NULL,
                "pointsAwarded" = 0,
                updated_at = NOW()
            WHERE id = ${previous.id}
            RETURNING *
        `
            : await sql`
            INSERT INTO submissions (
                "studentId",
                "studentName",
                "taskId",
                "taskTitle",
                "githubLink",
                notes,
                "screenshotUrl",
                "submittedAt",
                status,
                "pointsAwarded",
                created_at,
                updated_at
            ) VALUES (
                ${String(user.id)},
                ${user.name || 'Student'},
                ${String(taskId)},
                ${task.title || 'Task'},
                ${githubLink.trim()},
                ${notes || null},
                ${screenshotUrl || null},
                NOW(),
                'pending',
                0,
                NOW(),
                NOW()
            )
            RETURNING *
        `;

        await notifyAdmins({
            title: previous ? 'Task resubmitted' : 'New task submission',
            message: `${user.name || 'A student'} ${previous ? 'resubmitted' : 'submitted'} "${task.title || 'a task'}" for review.`,
            type: 'submission',
            link: '/admin/submissions',
        });

        return NextResponse.json(
            {
                message: previous ? 'Task resubmitted for review' : 'Task submitted successfully',
                submission: formatSubmission(inserted[0]),
                data: formatSubmission(inserted[0]),
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('API /student/tasks/[id]/submit POST error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to submit task: ' + publicError(error) },
            { status: 500 }
        );
    }
}

/** Trims the link and adds https:// when the student left out the scheme. */
function withScheme(value: string): string {
    const v = String(value || '').trim();
    if (!v) return '';
    return /^[a-z][a-z0-9+.-]*:/i.test(v) ? v : `https://${v}`;
}
