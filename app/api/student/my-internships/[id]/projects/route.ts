import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { ensureInternshipProjectsSchema } from '@/lib/internship-projects';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Projects in this internship that the signed-in student is on, with their team (names and roles only). */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
    const authUser = await getAuthUser();
    if (!authUser) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

    try {
        await ensureInternshipProjectsSchema();
        const uid = String(authUser.id);
        const iid = String(params.id);

        const projects = await sql`
            SELECT p.id, p.title, p.description, p.status, p."techStack", p."repoUrl", p."dueDate",
                   me.role AS "myRole"
            FROM internship_projects p
            JOIN internship_project_members me ON me."projectId" = p.id AND me."userId" = ${uid}
            WHERE p."internshipId" = ${iid}
            ORDER BY p.created_at DESC
        `;
        if (projects.length === 0) return NextResponse.json({ status: 'success', data: [] });

        const ids = projects.map((p: any) => p.id);
        const team = await sql`
            SELECT m."projectId", m."userId", m.role, COALESCE(u.name, 'Teammate') AS name
            FROM internship_project_members m
            LEFT JOIN users u ON u.id::text = m."userId"
            WHERE m."projectId" = ANY(${ids})
            ORDER BY m.created_at ASC
        `;

        return NextResponse.json({
            status: 'success',
            data: projects.map((p: any) => ({
                ...p,
                team: team
                    .filter((m: any) => m.projectId === p.id)
                    .map((m: any) => ({ name: m.name, role: m.role, isMe: String(m.userId) === uid })),
            })),
        });
    } catch (error: any) {
        console.error('Student projects failed:', error);
        return NextResponse.json({ message: 'Failed to load projects' }, { status: 500 });
    }
}
