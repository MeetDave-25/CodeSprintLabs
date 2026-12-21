import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const defaults = {
    platformName: 'CodeSprint Labs',
    supportEmail: 'contact@codesprintlabs.com',
    phone: '+91 81609 01481',
    address: 'Ahmedabad, Gujarat, India',
    allowRegistrations: true,
    maintenanceMode: false,
};

export async function GET(request: NextRequest) {
    try {
        try {
            const rows = await sql`SELECT * FROM settings LIMIT 1`;
            if (rows && rows.length > 0) {
                // Only fields that are safe to show publicly (never secrets stored in settings).
                const row = rows[0];
                const safe: Record<string, any> = { ...defaults };
                for (const k of Object.keys(defaults)) if (row[k] !== undefined && row[k] !== null) safe[k] = row[k];
                if (row.phone) safe.phone = row.phone;
                if (row.address) safe.address = row.address;
                return NextResponse.json({ status: 'success', data: safe });
            }
        } catch {
            // settings table may not exist
        }
        return NextResponse.json({ status: 'success', data: defaults });
    } catch (error: any) {
        console.error('GET /api/public/settings error:', error);
        return NextResponse.json({ status: 'success', data: defaults });
    }
}
