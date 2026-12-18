import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureEnquiriesSchema } from '@/lib/enquiries';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/enquiries  (public: save a project enquiry from the Services page)
export async function POST(request: NextRequest) {
    try {
        await ensureEnquiriesSchema();
        const b = await request.json().catch(() => ({}));
        const name = String(b.name || '').trim();
        const email = String(b.email || '').trim();
        if (!name || !email) {
            return NextResponse.json({ message: 'Name and email are required' }, { status: 422 });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json({ message: 'Please enter a valid email address' }, { status: 422 });
        }

        await sql`
            INSERT INTO enquiries (name, email, phone, company, service, budget, message, status, created_at)
            VALUES (
                ${name}, ${email}, ${String(b.phone || '').trim() || null}, ${String(b.company || '').trim() || null},
                ${String(b.service || '').trim() || null}, ${String(b.budget || '').trim() || null},
                ${String(b.message || '').trim() || null}, 'new', NOW()
            )
        `;
        return NextResponse.json({ status: 'success', message: 'Enquiry received. We will get back to you soon.' });
    } catch (error: any) {
        console.error('POST /api/enquiries error:', error);
        return NextResponse.json({ message: 'Internal server error', error: error?.message }, { status: 500 });
    }
}
