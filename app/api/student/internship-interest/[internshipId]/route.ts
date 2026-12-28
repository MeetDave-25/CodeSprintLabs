import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureEnquiriesSchema } from '@/lib/enquiries';
import { notifyAdmins } from '@/lib/notify';
import { hit, tooMany } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/student/internship-interest/[internshipId] - ask the admin about a paid place (shown in Admin > Enquiries)
export async function POST(request: NextRequest, { params }: { params: { internshipId: string } }) {
    try {
        const user = await getAuthUser();
        if (!user) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

        const body = await request.json().catch(() => ({}));
        const phone = String(body.phone || '').trim();
        const message = String(body.message || '').trim().slice(0, 1000);
        if (!/^[+\d][\d\s-]{6,18}$/.test(phone)) {
            return NextResponse.json({ message: 'Enter a valid phone number' }, { status: 422 });
        }

        const limited = await hit(`internship-interest:${user.id}`, 10, 60 * 60);
        if (!limited.ok) return tooMany(limited.retryAfter, 'requests');

        const found = await sql`SELECT title FROM internships WHERE id::text = ${String(params.internshipId)} AND "isActive" = true LIMIT 1`;
        if (found.length === 0) return NextResponse.json({ message: 'Internship not found' }, { status: 404 });

        await ensureEnquiriesSchema();
        const service = `Internship: ${found[0].title}`.slice(0, 200);
        // Asking again within a week updates the same enquiry instead of adding another.
        const updated = await sql`
            UPDATE enquiries SET phone = ${phone}, message = COALESCE(${message || null}, message)
            WHERE email = ${user.email} AND service = ${service} AND created_at > NOW() - INTERVAL '7 days'
            RETURNING id
        `;
        if (updated.length === 0) {
            await sql`
                INSERT INTO enquiries (name, email, phone, service, message, status, created_at)
                VALUES (${user.name || user.email}, ${user.email}, ${phone}, ${service}, ${message || null}, 'new', NOW())
            `;
            await notifyAdmins({
                title: 'Someone wants an internship',
                message: `${user.name || 'A student'} asked about ${found[0].title}. Phone: ${phone}`,
                type: 'enrollment',
                link: '/admin/enquiries',
            });
        }
        return NextResponse.json({ status: 'success', message: 'Our admin will contact you soon.' });
    } catch (error: any) {
        console.error('POST /api/student/internship-interest error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
