import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET student's enrollment requests
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser) {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const rows = await sql`
            SELECT e.*,
                i.title as "internshipTitle",
                i.description as "internshipDescription",
                i.domain as "internshipDomain",
                i.duration as "internshipDuration",
                i."companyName", i.type, i.location, i.stipend
            FROM enrollment_requests e
            LEFT JOIN internships i ON i.id::text = e."internshipId"::text
            WHERE e."userId"::text = ${String(authUser.id)}
            ORDER BY e.created_at DESC
        `;

        return NextResponse.json({ status: 'success', data: rows });
    } catch (error: any) {
        console.error('GET /api/student/enrollment-requests error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

