import { NextResponse } from 'next/server';
import sql from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ENDS = Date.parse('2027-01-16T00:00:00+05:30');

/** Is the New Year look on? Until 15 January, unless an admin turned it off in Admin > Settings. */
export async function GET() {
    const cache = { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600' } };
    if (Date.now() >= ENDS) return NextResponse.json({ newYear: false }, cache);
    try {
        const rows = await sql`SELECT value FROM settings WHERE key = 'new_year_theme' LIMIT 1`;
        return NextResponse.json({ newYear: rows[0]?.value !== 'false' }, cache);
    } catch (error) {
        console.error('GET /api/public/theme error:', error);
        return NextResponse.json({ newYear: false }, { headers: { 'Cache-Control': 'no-store' } });
    }
}
