import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureEnquiriesSchema } from '@/lib/enquiries';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/admin/enquiries
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }
        await ensureEnquiriesSchema();
        const rows = await sql`SELECT * FROM enquiries ORDER BY created_at DESC`;
        return NextResponse.json({ status: 'success', data: rows.map((r: any) => ({ ...r, id: String(r.id) })) });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
