import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { fetchEnrollment, buildCompletionLetterPdf, pdfResponseHeaders } from '@/lib/enrollment-documents';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const e = await fetchEnrollment(params.id, { statuses: ['completed'], progress: true });
        if (!e) {
            return NextResponse.json({ message: 'Review the internship first to generate the completion letter' }, { status: 404 });
        }

        return new NextResponse(new Uint8Array(buildCompletionLetterPdf(e)), {
            headers: pdfResponseHeaders('Completion_Letter', e.studentName),
        });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
