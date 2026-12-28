import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { PUBLIC_CACHE } from '@/lib/public-cache';
import { formatCourse } from '@/lib/data-formatters';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const id = params.id;
        const rows = await sql`
            SELECT * FROM courses WHERE id = ${id} LIMIT 1
        `;

        if (!rows || rows.length === 0) {
            return NextResponse.json({ message: 'Course not found' }, { status: 404 });
        }

        return NextResponse.json({
            status: 'success',
            data: formatCourse(rows[0]),
        }, { headers: PUBLIC_CACHE });
    } catch (error: any) {
        console.error('API /courses/[id] GET error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to fetch course: ' + publicError(error) },
            { status: 500 }
        );
    }
}

