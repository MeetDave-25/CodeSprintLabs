import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/admin/team?search=&status=
export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const search = (searchParams.get('search') || '').trim().toLowerCase();
        const status = searchParams.get('status');

        let members = await sql`SELECT * FROM team_members ORDER BY "order" ASC, id ASC`;

        if (status === 'active') members = members.filter((m: any) => m.isActive);
        else if (status === 'inactive') members = members.filter((m: any) => !m.isActive);
        if (search) {
            members = members.filter((m: any) =>
                [m.name, m.role, m.email].some((v) => String(v || '').toLowerCase().includes(search))
            );
        }

        const data = members.map((m: any) => ({ ...m, id: String(m.id) }));
        // Return under both keys so either caller shape works.
        return NextResponse.json({ status: 'success', data, members: data });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

// POST /api/admin/team
export async function POST(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const { name, role, bio, email, phone, image, linkedin, github, twitter, gradient, order, isActive } = body;

        if (!name || !role) {
            return NextResponse.json({ message: 'name and role are required' }, { status: 422 });
        }

        const result = await sql`
            INSERT INTO team_members (name, role, bio, email, phone, image, linkedin, github, twitter, gradient, "order", "isActive", created_at, updated_at)
            VALUES (
                ${name}, ${role}, ${bio || null}, ${email || null}, ${phone || null}, ${image || null},
                ${linkedin || null}, ${github || null}, ${twitter || null},
                ${gradient || 'from-brand-400 to-brand-300'},
                ${order ?? 0}, ${isActive !== false}, NOW(), NOW()
            )
            RETURNING *
        `;

        return NextResponse.json(
            { status: 'success', message: 'Team member created', data: result[0] },
            { status: 201 }
        );
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
