import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { ensureProgramsSchema } from '@/lib/programs';
import { hit, clientIp, tooMany } from '@/lib/rate-limit';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// POST /api/programs/[id]/register  (public: save a registration)
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        const limited = await hit(`program-reg:ip:${clientIp()}`, 10, 60 * 60);
        if (!limited.ok) return tooMany(limited.retryAfter, 'registrations');
        await ensureProgramsSchema();
        const body = await request.json().catch(() => ({}));
        const cap = (v: unknown, n: number) => String(v || '').trim().slice(0, n);
        const name = cap(body.name, 120);
        const email = cap(body.email, 254);
        const phone = cap(body.phone, 30);
        const organisation = cap(body.organisation, 200);
        const message = cap(body.message, 5000);

        if (!name || !email) {
            return NextResponse.json({ message: 'Name and email are required' }, { status: 422 });
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json({ message: 'Please enter a valid email address' }, { status: 422 });
        }

        const prog = await sql`SELECT id, title, type FROM programs WHERE id::text = ${String(params.id)} LIMIT 1`;
        if (!prog || prog.length === 0) {
            return NextResponse.json({ message: 'Program not found' }, { status: 404 });
        }
        const p = prog[0];

        await sql`
            INSERT INTO program_registrations
                ("programId", "programTitle", "programType", name, email, phone, organisation, message, status, created_at)
            VALUES (${p.id}, ${p.title}, ${p.type}, ${name}, ${email}, ${phone || null}, ${organisation || null}, ${message || null}, 'new', NOW())
        `;

        return NextResponse.json({ status: 'success', message: 'Registration received. We will get back to you soon.' });
    } catch (error: any) {
        console.error('POST /api/programs/[id]/register error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
