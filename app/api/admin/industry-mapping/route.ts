import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { filterMapping, loadMapping, mappingSheets } from '@/lib/industry-mapping';
import { buildXlsx } from '@/lib/xlsx';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/industry-mapping             the choices for the download window
 * GET /api/admin/industry-mapping?format=xlsx the Excel file (internshipId, college, status narrow it)
 */
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const all = await loadMapping();

        if (searchParams.get('format') !== 'xlsx') {
            // No personal details here: just enough to fill the choices and count the matches.
            return NextResponse.json({
                data: all.map((r) => ({
                    internshipId: r.internshipId, internship: r.internship,
                    collegeKey: r.collegeKey, college: r.college,
                    completed: r.completed,
                })),
            });
        }

        const rows = filterMapping(all, {
            internshipId: searchParams.get('internshipId'),
            college: searchParams.get('college'),
            status: searchParams.get('status'),
        });
        if (rows.length === 0) return NextResponse.json({ message: 'No students match these choices.' }, { status: 404 });

        const now = new Date();
        const people = new Set(rows.map((r) => r.userId)).size;
        const day = now.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' });
        const file = buildXlsx(mappingSheets(rows, `CodeSprint Labs, ${day}. ${people} ${people === 1 ? 'student' : 'students'}, ${rows.length} internship ${rows.length === 1 ? 'place' : 'places'}`));

        return new NextResponse(new Uint8Array(file), {
            headers: {
                'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                'Content-Disposition': `attachment; filename="Industry_Mapping_${now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' })}.xlsx"`,
                'Cache-Control': 'private, no-store',
            },
        });
    } catch (error: any) {
        console.error('GET /api/admin/industry-mapping error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
