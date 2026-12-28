import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { PUBLIC_CACHE } from '@/lib/public-cache';
import { formatInternship } from '@/lib/data-formatters';
import { enrolledCounts } from '@/lib/enrollment-counts';
import { freeInternshipsOpen, takesApplications } from '@/lib/enrollment-window';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const domain = searchParams.get('domain');
        const difficulty = searchParams.get('difficulty');
        const search = searchParams.get('search');

        // Fetch active internships
        let rows;
        if (domain && difficulty) {
            rows = await sql`
                SELECT * FROM internships
                WHERE "isActive" = true
                  AND domain = ${domain}
                  AND difficulty = ${difficulty}
                ORDER BY created_at DESC
            `;
        } else if (domain) {
            rows = await sql`
                SELECT * FROM internships
                WHERE "isActive" = true
                  AND domain = ${domain}
                ORDER BY created_at DESC
            `;
        } else if (difficulty) {
            rows = await sql`
                SELECT * FROM internships
                WHERE "isActive" = true
                  AND difficulty = ${difficulty}
                ORDER BY created_at DESC
            `;
        } else {
            rows = await sql`
                SELECT * FROM internships
                WHERE "isActive" = true
                ORDER BY created_at DESC
            `;
        }

        let filtered = rows || [];
        if (search) {
            const s = search.toLowerCase();
            filtered = filtered.filter(
                (item: any) =>
                    item.title?.toLowerCase().includes(s) ||
                    item.companyName?.toLowerCase().includes(s) ||
                    item.domain?.toLowerCase().includes(s)
            );
        }

        // Show the real number of enrolled students, not the stored counter.
        const [counts, freeOpen] = await Promise.all([enrolledCounts(filtered.map((r: any) => r.id)), freeInternshipsOpen()]);
        const data = filtered.map((row: any) => ({
            ...formatInternship({ ...row, enrolled: counts.get(String(row.id)) ?? 0 }),
            takesApplications: takesApplications(row.price, freeOpen),
        }));

        return NextResponse.json({
            status: 'success',
            data,
        }, { headers: PUBLIC_CACHE });
    } catch (error: any) {
        console.error('API /internships error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to fetch internships: ' + publicError(error) },
            { status: 500 }
        );
    }
}

