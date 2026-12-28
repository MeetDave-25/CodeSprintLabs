import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { PUBLIC_CACHE } from '@/lib/public-cache';
import { formatInternship } from '@/lib/data-formatters';
import { enrolledCounts } from '@/lib/enrollment-counts';
import { freeInternshipsOpen, takesApplications } from '@/lib/enrollment-window';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const id = params.id;
        if (!id) {
            return NextResponse.json({ message: 'Internship ID is required' }, { status: 400 });
        }

        const rows = await sql`
            SELECT * FROM internships
            WHERE id = ${id}
            LIMIT 1
        `;

        if (!rows || rows.length === 0) {
            return NextResponse.json({ message: 'Internship not found' }, { status: 404 });
        }

        const internship = rows[0];

        // Fetch associated tasks
        const tasks = await sql`
            SELECT * FROM tasks
            WHERE "internshipId" = ${String(id)}
              AND "isActive" = true
            ORDER BY "dayNumber" ASC, created_at ASC
        `;

        const [counts, freeOpen] = await Promise.all([enrolledCounts([internship.id]), freeInternshipsOpen()]);
        const data = {
            ...formatInternship({ ...internship, enrolled: counts.get(String(internship.id)) ?? 0 }, tasks || []),
            takesApplications: takesApplications(internship.price, freeOpen),
        };

        return NextResponse.json({
            status: 'success',
            data,
        }, { headers: PUBLIC_CACHE });
    } catch (error: any) {
        console.error('API /internships/[id] error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to fetch internship: ' + publicError(error) },
            { status: 500 }
        );
    }
}

