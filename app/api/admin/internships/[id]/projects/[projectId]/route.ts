import { publicError } from '@/lib/rate-limit';
import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import {
    ensureInternshipProjectsSchema,
    loadProjects,
    setProjectMembers,
    validateProject,
} from '@/lib/internship-projects';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: { id: string; projectId: string } };

function parseProjectId(v: string): number | null {
    const n = Number(v);
    return Number.isInteger(n) && n > 0 ? n : null;
}

/** Updates a project's details and replaces its member list. */
export async function PATCH(request: NextRequest, { params }: Ctx) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const projectId = parseProjectId(params.projectId);
    if (!projectId) return NextResponse.json({ message: 'Invalid project id' }, { status: 400 });

    const body = await request.json().catch(() => null);
    const parsed = validateProject(body);
    if (!parsed.ok) return NextResponse.json({ message: parsed.message }, { status: 422 });

    try {
        await ensureInternshipProjectsSchema();
        const internshipId = String(params.id);
        const p = parsed.value;
        const rows = await sql`
            UPDATE internship_projects SET
                title = ${p.title},
                description = ${p.description},
                status = ${p.status},
                "techStack" = ${p.techStack},
                "repoUrl" = ${p.repoUrl},
                "dueDate" = ${p.dueDate},
                updated_at = NOW()
            WHERE id = ${projectId} AND "internshipId" = ${internshipId}
            RETURNING id
        `;
        if (rows.length === 0) return NextResponse.json({ message: 'Project not found' }, { status: 404 });

        await setProjectMembers(projectId, internshipId, p.members);
        const projects = await loadProjects(internshipId);
        return NextResponse.json({ status: 'success', data: projects.find((x: any) => x.id === projectId) ?? null });
    } catch (error: any) {
        console.error('Update project failed:', error);
        return NextResponse.json({ message: 'Failed to update project' }, { status: 500 });
    }
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const projectId = parseProjectId(params.projectId);
    if (!projectId) return NextResponse.json({ message: 'Invalid project id' }, { status: 400 });

    try {
        await ensureInternshipProjectsSchema();
        const rows = await sql`
            DELETE FROM internship_projects
            WHERE id = ${projectId} AND "internshipId" = ${String(params.id)}
            RETURNING id
        `;
        if (rows.length === 0) return NextResponse.json({ message: 'Project not found' }, { status: 404 });
        return NextResponse.json({ status: 'success' });
    } catch (error: any) {
        return NextResponse.json({ message: 'Failed to delete project' }, { status: 500 });
    }
}
