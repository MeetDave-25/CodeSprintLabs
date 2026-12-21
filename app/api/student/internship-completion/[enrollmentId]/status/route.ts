import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { fetchEnrollment } from '@/lib/enrollment-documents';
import { completionState } from '@/lib/enrollment-lifecycle';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: { enrollmentId: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const e = await fetchEnrollment(params.enrollmentId, { userId: String(authUser.id), progress: true });
        if (!e) {
            return NextResponse.json({ message: 'Enrollment not found' }, { status: 404 });
        }

        return NextResponse.json({ status: 'success', data: completionState(e, e.progress) });
    } catch (error: any) {
        console.error('GET /api/student/internship-completion/[enrollmentId]/status error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
