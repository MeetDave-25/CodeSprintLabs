import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { formatCertificate } from '@/lib/data-formatters';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    try {
        const rows = await sql`
            SELECT * FROM certificates ORDER BY "issueDate" DESC, created_at DESC
        `;

        const data = (rows || []).map(formatCertificate);

        return NextResponse.json({
            status: 'success',
            data,
        });
    } catch (error: any) {
        console.error('API /admin/certificates GET error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to fetch certificates: ' + publicError(error) },
            { status: 500 }
        );
    }
}

