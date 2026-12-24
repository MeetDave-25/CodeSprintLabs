import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser, hashPassword } from '@/lib/auth-server';
import { parseStudentInput, generatePassword, shapeStudent } from '@/lib/admin-students';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const { searchParams } = new URL(request.url);
        const search = searchParams.get('search') || '';
        const status = searchParams.get('status') || '';
        const page = Math.max(1, parseInt(searchParams.get('page') || '1'));
        const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20')));
        const offset = (page - 1) * limit;
        const internship = searchParams.get('internship') || '';

        // Enrollments that count as "enrolled" for the admin view.
        const internshipFilter = internship
            ? sql`AND EXISTS (
                SELECT 1 FROM enrollment_requests e
                LEFT JOIN internships i ON i.id::text = e."internshipId"::text
                WHERE e."userId"::text = users.id::text
                  AND e.status IN ('approved', 'completion_requested', 'completed')
                  AND COALESCE(i.title, 'Internship #' || e."internshipId"::text) = ${internship}
            )`
            : sql``;

        let students;
        let countResult;

        if (search) {
            students = await sql`
                SELECT id, name, email, role, avatar, status,
                    phone, "totalPoints", "tasksCompleted", "coursesCompleted", created_at as "createdAt"
                FROM users
                WHERE role = 'student'
                AND (LOWER(name) LIKE ${'%' + search.toLowerCase() + '%'} OR LOWER(email) LIKE ${'%' + search.toLowerCase() + '%'})
                ${status ? sql`AND status = ${status}` : sql``}
                ${internshipFilter}
                ORDER BY created_at DESC
                LIMIT ${limit} OFFSET ${offset}
            `;
            countResult = await sql`
                SELECT COUNT(*) as total FROM users
                WHERE role = 'student'
                AND (LOWER(name) LIKE ${'%' + search.toLowerCase() + '%'} OR LOWER(email) LIKE ${'%' + search.toLowerCase() + '%'})
                ${status ? sql`AND status = ${status}` : sql``}
                ${internshipFilter}
            `;
        } else {
            students = await sql`
                SELECT id, name, email, role, avatar, status,
                    phone, "totalPoints", "tasksCompleted", "coursesCompleted", created_at as "createdAt"
                FROM users
                WHERE role = 'student'
                ${status ? sql`AND status = ${status}` : sql``}
                ${internshipFilter}
                ORDER BY created_at DESC
                LIMIT ${limit} OFFSET ${offset}
            `;
            countResult = await sql`
                SELECT COUNT(*) as total FROM users WHERE role = 'student'
                ${status ? sql`AND status = ${status}` : sql``}
                ${internshipFilter}
            `;
        }

        const total = Number(countResult[0]?.total) || 0;

        // Internship titles per student (falls back to the id if the internship was deleted).
        const ids = students.map((s: any) => String(s.id));
        const enrolledRows = ids.length
            ? await sql`
                SELECT e."userId"::text AS "userId",
                    COALESCE(i.title, 'Internship #' || e."internshipId"::text) AS title
                FROM enrollment_requests e
                LEFT JOIN internships i ON i.id::text = e."internshipId"::text
                WHERE e."userId"::text = ANY(${ids})
                  AND e.status IN ('approved', 'completion_requested', 'completed')
                ORDER BY e.created_at ASC
            `
            : [];
        const enrolledBy = new Map<string, string[]>();
        for (const r of enrolledRows as any[]) {
            const list = enrolledBy.get(r.userId) || [];
            if (!list.includes(r.title)) list.push(r.title);
            enrolledBy.set(r.userId, list);
        }

        return NextResponse.json({
            students: students.map((s: any) => ({
                ...s,
                id: String(s.id),
                phone: s.phone || '',
                enrolledInternships: enrolledBy.get(String(s.id)) || [],
                totalPoints: Number(s.totalPoints) || 0,
                tasksCompleted: Number(s.tasksCompleted) || 0,
                coursesCompleted: Number(s.coursesCompleted) || 0,
            })),
            pagination: {
                total,
                page,
                limit,
                totalPages: Math.ceil(total / limit),
            },
        });
    } catch (error: any) {
        console.error('GET /api/admin/students error:', error);
        return NextResponse.json(
            { message: 'Internal server error' },
            { status: 500 }
        );
    }
}

/**
 * Creates a student account. If no password is given, a random one is generated and
 * returned once in the response so the admin can share it with the student.
 */
export async function POST(request: NextRequest) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const body = await request.json().catch(() => ({}));
        const parsed = parseStudentInput(body, true);
        if ('error' in parsed) return NextResponse.json({ message: parsed.error }, { status: 422 });
        const d = parsed.data;

        const taken = await sql`SELECT id FROM users WHERE LOWER(email) = ${d.email!} LIMIT 1`;
        if (taken.length > 0) {
            return NextResponse.json({ message: 'An account with this email already exists.' }, { status: 422 });
        }

        const generated = d.password ? null : generatePassword();
        const hashed = await hashPassword(d.password || generated!);
        const now = new Date().toISOString();

        const inserted = await sql`
            INSERT INTO users (
                name, email, password, role, phone, city, bio, "collegeName", course,
                "enrollmentNumber", "rollNumber", status, "joinedDate", email_verified_at,
                "totalPoints", "tasksCompleted", "coursesCompleted", created_at, updated_at
            ) VALUES (
                ${d.name!}, ${d.email!}, ${hashed}, 'student', ${d.phone ?? null}, ${d.city ?? null},
                ${d.bio ?? null}, ${d.collegeName ?? null}, ${d.course ?? null},
                ${d.enrollmentNumber ?? null}, ${d.rollNumber ?? null}, ${d.status || 'active'},
                ${now}, ${now}, ${d.totalPoints ?? 0}, 0, 0, NOW(), NOW()
            )
            RETURNING id, name, email, role, avatar, status, phone, city, bio,
                "collegeName", course, "enrollmentNumber", "rollNumber",
                "totalPoints", "tasksCompleted", "coursesCompleted", created_at AS "createdAt"
        `;

        return NextResponse.json(
            {
                message: 'Student created successfully',
                student: { ...shapeStudent(inserted[0]), enrolledInternships: [] },
                // Shown once to the admin; never stored in plain text.
                generatedPassword: generated,
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('POST /api/admin/students error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
