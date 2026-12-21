import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { formatTask } from '@/lib/data-formatters';
import { ensureInternshipProjectsSchema, projectIdForInternship } from '@/lib/internship-projects';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    try {
        const { searchParams } = new URL(request.url);
        const source = searchParams.get('source');
        const internshipId = searchParams.get('internshipId');
        const courseId = searchParams.get('courseId');
        const difficulty = searchParams.get('difficulty');
        const search = searchParams.get('search');

        await ensureInternshipProjectsSchema();
        let rows;
        if (internshipId) {
            rows = await sql`
                SELECT t.*, ip.title AS "projectTitle" FROM tasks t
                LEFT JOIN internship_projects ip ON ip.id = t."projectId"
                WHERE t."internshipId" = ${internshipId}
                ORDER BY t."dayNumber" ASC, t.created_at DESC
            `;
        } else if (courseId) {
            rows = await sql`
                SELECT * FROM tasks
                WHERE "courseId" = ${courseId}
                ORDER BY "dayNumber" ASC, created_at DESC
            `;
        } else if (source) {
            rows = await sql`
                SELECT t.*, ip.title AS "projectTitle" FROM tasks t
                LEFT JOIN internship_projects ip ON ip.id = t."projectId"
                WHERE t.source = ${source}
                ORDER BY t."dayNumber" ASC, t.created_at DESC
            `;
        } else {
            rows = await sql`
                SELECT t.*, ip.title AS "projectTitle" FROM tasks t
                LEFT JOIN internship_projects ip ON ip.id = t."projectId"
                ORDER BY t."dayNumber" ASC, t.created_at DESC
            `;
        }

        let filtered = rows || [];
        if (difficulty) {
            filtered = filtered.filter((t: any) => t.difficulty?.toLowerCase() === difficulty.toLowerCase());
        }
        if (search) {
            const s = search.toLowerCase();
            filtered = filtered.filter((t: any) => t.title?.toLowerCase().includes(s) || t.domain?.toLowerCase().includes(s));
        }

        const data = filtered.map(formatTask);

        return NextResponse.json({
            status: 'success',
            data,
        });
    } catch (error: any) {
        console.error('API /admin/tasks GET error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to fetch tasks: ' + publicError(error) },
            { status: 500 }
        );
    }
}

export async function POST(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    try {
        const body = await request.json().catch(() => ({}));
        const {
            title,
            description,
            difficulty = 'Easy',
            points = 10,
            dayNumber = 1,
            dueDate = null,
            requirements = [],
            internshipId = null,
            courseId = null,
            moduleId = null,
            source = 'internship',
            domain = null,
            language = null,
            isActive = true,
        } = body;

        if (!title || !title.trim()) {
            return NextResponse.json({ message: 'Task title is required' }, { status: 422 });
        }

        const cleanDueDate = dueDate && String(dueDate).trim() !== '' ? new Date(dueDate).toISOString() : null;

        await ensureInternshipProjectsSchema();
        const projectId = await projectIdForInternship(body.projectId, internshipId);
        if (projectId === 'invalid') {
            return NextResponse.json({ message: 'Choose a project from the same internship' }, { status: 422 });
        }

        const inserted = await sql`
            INSERT INTO tasks (
                title,
                description,
                difficulty,
                points,
                "dayNumber",
                "dueDate",
                requirements,
                "internshipId",
                "courseId",
                "moduleId",
                "projectId",
                source,
                domain,
                language,
                "isActive",
                created_at,
                updated_at
            ) VALUES (
                ${title.trim()},
                ${description || ''},
                ${difficulty},
                ${Number(points) || 0},
                ${Number(dayNumber) || 1},
                ${cleanDueDate},
                ${JSON.stringify(requirements || [])},
                ${internshipId ? String(internshipId) : null},
                ${courseId ? String(courseId) : null},
                ${moduleId || null},
                ${projectId},
                ${source || 'internship'},
                ${domain || null},
                ${language || null},
                ${Boolean(isActive)},
                NOW(),
                NOW()
            )
            RETURNING *
        `;

        return NextResponse.json(
            {
                status: 'success',
                message: 'Task created successfully',
                data: formatTask(inserted[0]),
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('API /admin/tasks POST error:', error);
        return NextResponse.json(
            { status: 'error', message: 'Failed to create task: ' + publicError(error) },
            { status: 500 }
        );
    }
}

