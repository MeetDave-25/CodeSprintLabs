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

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        await ensureInternshipProjectsSchema();
        const projects = await loadProjects(String(params.id));
        return NextResponse.json({ status: 'success', data: projects });
    } catch (error: any) {
        return NextResponse.json({ message: 'Failed to load projects' }, { status: 500 });
    }
}

/** Creates a project inside the internship and assigns the chosen enrolled students. */
export async function POST(request: NextRequest, { params }: { params: { id: string } }) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = validateProject(body);
    if (!parsed.ok) {
        return NextResponse.json({ message: parsed.message }, { status: 422 });
    }

    try {
        await ensureInternshipProjectsSchema();
        const internshipId = String(params.id);

        const exists = await sql`SELECT id FROM internships WHERE id::text = ${internshipId} LIMIT 1`;
        if (exists.length === 0) {
            return NextResponse.json({ message: 'Internship not found' }, { status: 404 });
        }

        const p = parsed.value;
        const rows = await sql`
            INSERT INTO internship_projects
                ("internshipId", title, description, status, "techStack", "repoUrl", "dueDate")
            VALUES
                (${internshipId}, ${p.title}, ${p.description}, ${p.status}, ${p.techStack}, ${p.repoUrl}, ${p.dueDate})
            RETURNING id
        `;
        const projectId = rows[0].id as number;
        await setProjectMembers(projectId, internshipId, p.members);

        const projects = await loadProjects(internshipId);
        return NextResponse.json(
            { status: 'success', data: projects.find((x: any) => x.id === projectId) ?? null },
            { status: 201 },
        );
    } catch (error: any) {
        console.error('Create project failed:', error);
        return NextResponse.json({ message: 'Failed to create project' }, { status: 500 });
    }
}
