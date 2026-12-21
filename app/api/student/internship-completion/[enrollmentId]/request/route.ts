import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { fetchEnrollment } from '@/lib/enrollment-documents';
import { completionState, ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import { fmtDay, MIN_COMPLETION_SHARE, timelineOf } from '@/lib/internship-timeline';
import { notifyAdmins } from '@/lib/notify';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest, { params }: { params: { enrollmentId: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        await ensureLifecycleSchema();
        const e = await fetchEnrollment(params.enrollmentId, { userId: String(authUser.id), progress: true });
        if (!e) {
            return NextResponse.json({ message: 'Enrollment not found' }, { status: 404 });
        }
        if (e.status !== 'approved') {
            return NextResponse.json({ message: 'Completion can only be requested for an active internship' }, { status: 422 });
        }
        if (e.progress.totalTasks > 0 && e.progress.tasksCompleted < e.progress.totalTasks) {
            return NextResponse.json({ message: 'Complete all tasks before requesting a completion review' }, { status: 422 });
        }

        // Each student runs on their own clock; finishing early is fine once a minimum share of it has passed.
        const t = await sql`
            SELECT e."startDate", e."endDate", e."plannedEndDate", e."approvedAt", e.status, i.duration
            FROM enrollment_requests e
            LEFT JOIN internships i ON i.id::text = e."internshipId"::text
            WHERE e.id::text = ${String(params.enrollmentId)} LIMIT 1
        `;
        const timeline = t[0] ? timelineOf(t[0], t[0].duration) : null;
        if (timeline && !timeline.minPeriodMet) {
            return NextResponse.json({
                message: `You can request completion from ${fmtDay(timeline.earliestCompletionDate)}. Interns need to spend at least ${Math.round(MIN_COMPLETION_SHARE * 100)}% of their ${timeline.totalDays}-day internship period before completing.`,
                timeline,
            }, { status: 422 });
        }

        const updated = await sql`
            UPDATE enrollment_requests
            SET status = 'completion_requested', "completionRequestedAt" = NOW(), updated_at = NOW()
            WHERE id::text = ${String(params.enrollmentId)}
            RETURNING *
        `;

        await notifyAdmins({
            title: 'Completion review requested',
            message: `${authUser.name || e.studentName || 'A student'} finished all tasks${e.internshipTitle ? ` in ${e.internshipTitle}` : ''} and requested a completion review.`,
            type: 'completion',
            link: '/admin/completion-reviews',
        });

        return NextResponse.json({ status: 'success', data: completionState(updated[0], e.progress) });
    } catch (error: any) {
        console.error('POST /api/student/internship-completion/[enrollmentId]/request error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
