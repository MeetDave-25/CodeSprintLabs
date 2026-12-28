import { NextResponse } from 'next/server';
import sql from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Is the Christmas look on? Switched in Admin > Settings. On unless an admin turned it off. */
export async function GET() {
    try {
        const rows = await sql`SELECT value FROM settings WHERE key = 'christmas_theme' LIMIT 1`;
        return NextResponse.json(
            { christmas: rows[0]?.value !== 'false' },
            { headers: { 'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600' } }
        );
    } catch (error) {
        console.error('GET /api/public/theme error:', error);
        return NextResponse.json({ christmas: false }, { headers: { 'Cache-Control': 'no-store' } });
    }
}
