import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensurePortfolioSchema, formatPortfolio, uniqueSlug, validatePortfolio } from '@/lib/portfolio';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string } };

function parseId(v: string) {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const id = parseId(params.id);
    if (!id) return NextResponse.json({ message: 'Invalid id' }, { status: 400 });

    const parsed = validatePortfolio(await request.json().catch(() => null));
    if (!parsed.ok) return NextResponse.json({ message: parsed.message }, { status: 422 });

    try {
        await ensurePortfolioSchema();
        const current = await sql`SELECT title, slug FROM portfolio_projects WHERE id = ${id} LIMIT 1`;
        if (current.length === 0) return NextResponse.json({ message: 'Project not found' }, { status: 404 });

        const p = parsed.value;
        const slug = current[0].title === p.title ? current[0].slug : await uniqueSlug(p.title, id);
        const rows = await sql`
            UPDATE portfolio_projects SET
                slug = ${slug}, title = ${p.title}, category = ${p.category}, client = ${p.client},
                summary = ${p.summary}, description = ${p.description}, "techStack" = ${p.techStack},
                "coverImage" = ${p.coverImage}, "liveUrl" = ${p.liveUrl}, "repoUrl" = ${p.repoUrl},
                year = ${p.year}, highlights = ${JSON.stringify(p.highlights)}::jsonb,
                "isPublished" = ${p.isPublished}, "isFeatured" = ${p.isFeatured}, "order" = ${p.order},
                updated_at = NOW()
            WHERE id = ${id}
            RETURNING *
        `;
        return NextResponse.json({ status: 'success', data: formatPortfolio(rows[0]) });
    } catch (error: any) {
        console.error('Update portfolio project failed:', error);
        return NextResponse.json({ message: 'Failed to update project' }, { status: 500 });
    }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const id = parseId(params.id);
    if (!id) return NextResponse.json({ message: 'Invalid id' }, { status: 400 });
    try {
        await ensurePortfolioSchema();
        const rows = await sql`DELETE FROM portfolio_projects WHERE id = ${id} RETURNING id`;
        if (rows.length === 0) return NextResponse.json({ message: 'Project not found' }, { status: 404 });
        return NextResponse.json({ status: 'success' });
    } catch (error: any) {
        return NextResponse.json({ message: 'Failed to delete project' }, { status: 500 });
    }
}
