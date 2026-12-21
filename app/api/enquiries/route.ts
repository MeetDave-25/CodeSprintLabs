import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureEnquiriesSchema } from '@/lib/enquiries';
import { hit, clientIp, tooMany } from '@/lib/rate-limit';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/enquiries  (public: save a project enquiry from the Services page)
export async function POST(request: NextRequest) {
    try {
        const limited = await hit(`enquiry:ip:${clientIp()}`, 5, 60 * 60);
        if (!limited.ok) return tooMany(limited.retryAfter, 'enquiries');
        await ensureEnquiriesSchema();
        const b = await request.json().catch(() => ({}));
        const cap = (v: unknown, n: number) => String(v || '').trim().slice(0, n);
        const name = cap(b.name, 120);
        const email = cap(b.email, 254);
        if (!name || !email) {
            return NextResponse.json({ message: 'Name and email are required' }, { status: 422 });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json({ message: 'Please enter a valid email address' }, { status: 422 });
        }

        await sql`
            INSERT INTO enquiries (name, email, phone, company, service, budget, message, status, created_at)
            VALUES (
                ${name}, ${email}, ${cap(b.phone, 30) || null}, ${cap(b.company, 160) || null},
                ${cap(b.service, 120) || null}, ${cap(b.budget, 60) || null},
                ${cap(b.message, 5000) || null}, 'new', NOW()
            )
        `;
        return NextResponse.json({ status: 'success', message: 'Enquiry received. We will get back to you soon.' });
    } catch (error: any) {
        console.error('POST /api/enquiries error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
