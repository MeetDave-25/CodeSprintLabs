import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import { notifyUser } from '@/lib/notify';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        await ensureLifecycleSchema();
        const rows = await sql`SELECT * FROM enrollment_requests WHERE id::text = ${String(params.id)} LIMIT 1`;
        if (!rows || rows.length === 0) {
            return NextResponse.json({ message: 'Enrollment request not found' }, { status: 404 });
        }

        const enrollment = rows[0];
        if (!enrollment.withdrawalRequested || enrollment.withdrawalStatus !== 'pending') {
            return NextResponse.json({ message: 'No pending withdrawal request for this enrollment' }, { status: 400 });
        }

        const body = await request.json().catch(() => ({}));
        const note = body.note || '';

        const updated = await sql`
            UPDATE enrollment_requests SET
                "withdrawalStatus" = 'approved',
                "withdrawalApprovedAt" = NOW(),
                "withdrawalApprovedBy" = ${String(authUser.id)},
                "withdrawalAdminNote" = ${note},
                status = 'withdrawn',
                updated_at = NOW()
            WHERE id::text = ${String(params.id)}
            RETURNING *
        `;

        await notifyUser({
            userId: enrollment.userId,
            title: 'Withdrawal approved',
            message: 'Your withdrawal request has been approved. Your partial completion and relieving letters are ready to download.',
            type: 'enrollment',
            link: '/student/documents',
        });

        return NextResponse.json({ status: 'success', message: 'Withdrawal approved.', data: updated[0] });
    } catch (error: any) {
        console.error('POST /api/admin/withdrawal-requests/[id]/approve error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
