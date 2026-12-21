import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { fetchEnrollment, buildOfferLetterPdf } from '@/lib/enrollment-documents';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: NextRequest,
    { params }: { params: { enrollmentId: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const e = await fetchEnrollment(params.enrollmentId, { userId: String(authUser.id) });
        if (!e) {
            return NextResponse.json({ message: 'Enrollment not found or not approved' }, { status: 404 });
        }

        const pdf = buildOfferLetterPdf(e);
        return new NextResponse(new Uint8Array(pdf), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="Offer_Letter_${(e.studentName || 'student').replace(/\s+/g, '_')}.pdf"`,
            },
        });
    } catch (error: any) {
        console.error('GET /api/student/documents/[enrollmentId]/offer-letter error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
