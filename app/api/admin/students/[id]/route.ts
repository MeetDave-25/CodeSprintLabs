import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser, hashPassword, ensurePasswordChangedColumn } from '@/lib/auth-server';
import { parseStudentInput, shapeStudent } from '@/lib/admin-students';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function requireAdmin() {
    const authUser = await getAuthUser();
    return authUser && authUser.role === 'admin' ? authUser : null;
}

function badId(id: string) {
    return !/^\d{1,18}$/.test(id);
}

export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
    try {
        if (!(await requireAdmin())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        if (badId(params.id)) return NextResponse.json({ message: 'Student not found' }, { status: 404 });

        const users = await sql`
            SELECT id, name, email, role, avatar, status, phone, city, bio,
                "collegeName", course, "enrollmentNumber", "rollNumber",
                "totalPoints", "tasksCompleted", "coursesCompleted",
                email_verified_at AS "emailVerifiedAt", created_at AS "createdAt"
            FROM users
            WHERE id::text = ${params.id} AND role = 'student'
            LIMIT 1
        `;
        if (!users || users.length === 0) {
            return NextResponse.json({ message: 'Student not found' }, { status: 404 });
        }

        const enrollments = await sql`
            SELECT e.id, e.status, e.marks, e.created_at AS "createdAt",
                COALESCE(i.title, 'Internship #' || e."internshipId"::text) AS "internshipTitle"
            FROM enrollment_requests e
            LEFT JOIN internships i ON i.id::text = e."internshipId"::text
            WHERE e."userId"::text = ${params.id}
            ORDER BY e.created_at DESC
        `;

        return NextResponse.json({ student: shapeStudent(users[0]), enrollments });
    } catch (error: any) {
        console.error('GET /api/admin/students/[id] error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

/**
 * Updates any subset of: name, email, phone, city, collegeName, course, enrollmentNumber,
 * rollNumber, bio, status, totalPoints, password. Fields not sent stay unchanged.
 */
export async function PUT(request: NextRequest, { params }: { params: { id: string } }) {
    try {
        if (!(await requireAdmin())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        if (badId(params.id)) return NextResponse.json({ message: 'Student not found' }, { status: 404 });

        const body = await request.json().catch(() => ({}));
        const parsed = parseStudentInput(body, false);
        if ('error' in parsed) return NextResponse.json({ message: parsed.error }, { status: 422 });
        const d = parsed.data;
        if (Object.keys(d).length === 0) {
            return NextResponse.json({ message: 'Nothing to update' }, { status: 422 });
        }

        if (d.email) {
            const taken = await sql`
                SELECT id FROM users WHERE LOWER(email) = ${d.email} AND id::text <> ${params.id} LIMIT 1
            `;
            if (taken.length > 0) {
                return NextResponse.json({ message: 'Another account already uses this email.' }, { status: 422 });
            }
        }

        await ensurePasswordChangedColumn();
        const hashed = d.password ? await hashPassword(d.password) : null;
        const set = (k: keyof typeof d) => d[k] !== undefined;

        const updated = await sql`
            UPDATE users SET
                name = CASE WHEN ${set('name')}::boolean THEN ${d.name ?? null}::text ELSE name END,
                email = CASE WHEN ${set('email')}::boolean THEN ${d.email ?? null}::text ELSE email END,
                phone = CASE WHEN ${set('phone')}::boolean THEN ${d.phone ?? null}::text ELSE phone END,
                city = CASE WHEN ${set('city')}::boolean THEN ${d.city ?? null}::text ELSE city END,
                bio = CASE WHEN ${set('bio')}::boolean THEN ${d.bio ?? null}::text ELSE bio END,
                "collegeName" = CASE WHEN ${set('collegeName')}::boolean THEN ${d.collegeName ?? null}::text ELSE "collegeName" END,
                course = CASE WHEN ${set('course')}::boolean THEN ${d.course ?? null}::text ELSE course END,
                "enrollmentNumber" = CASE WHEN ${set('enrollmentNumber')}::boolean THEN ${d.enrollmentNumber ?? null}::text ELSE "enrollmentNumber" END,
                "rollNumber" = CASE WHEN ${set('rollNumber')}::boolean THEN ${d.rollNumber ?? null}::text ELSE "rollNumber" END,
                status = CASE WHEN ${set('status')}::boolean THEN ${d.status ?? null}::text ELSE status END,
                "totalPoints" = CASE WHEN ${set('totalPoints')}::boolean THEN ${d.totalPoints ?? 0}::int ELSE "totalPoints" END,
                password = COALESCE(${hashed}::text, password),
                "passwordChangedAt" = CASE WHEN ${hashed}::text IS NULL THEN "passwordChangedAt" ELSE NOW() END,
                updated_at = NOW()
            WHERE id::text = ${params.id} AND role = 'student'
            RETURNING id, name, email, role, avatar, status, phone, city, bio,
                "collegeName", course, "enrollmentNumber", "rollNumber",
                "totalPoints", "tasksCompleted", "coursesCompleted", created_at AS "createdAt"
        `;
        if (!updated || updated.length === 0) {
            return NextResponse.json({ message: 'Student not found' }, { status: 404 });
        }

        return NextResponse.json({ message: 'Student updated successfully', student: shapeStudent(updated[0]) });
    } catch (error: any) {
        console.error('PUT /api/admin/students/[id] error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

/**
 * Deletes the student and their working data (enrollments, submissions, team memberships,
 * notifications, push subscriptions, uploaded files) in one transaction.
 * Issued certificates and payment records are kept: certificates stay verifiable for
 * employers, and payments are financial records.
 */
export async function DELETE(_request: NextRequest, { params }: { params: { id: string } }) {
    try {
        if (!(await requireAdmin())) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        if (badId(params.id)) return NextResponse.json({ message: 'Student not found' }, { status: 404 });

        const exists = await sql`SELECT id FROM users WHERE id::text = ${params.id} AND role = 'student' LIMIT 1`;
        if (exists.length === 0) {
            return NextResponse.json({ message: 'Student not found' }, { status: 404 });
        }

        const id = params.id;
        await sql.transaction([
            sql`DELETE FROM submissions WHERE "studentId"::text = ${id}`,
            sql`DELETE FROM enrollment_requests WHERE "userId"::text = ${id}`,
            sql`DELETE FROM internship_project_members WHERE "userId"::text = ${id}`,
            sql`DELETE FROM notifications WHERE "userId"::text = ${id}`,
            sql`DELETE FROM push_subscriptions WHERE "userId"::text = ${id}`,
            sql`DELETE FROM stored_files WHERE "userId"::text = ${id}`,
            sql`DELETE FROM sessions WHERE user_id::text = ${id}`,
            sql`DELETE FROM users WHERE id::text = ${id} AND role = 'student'`,
        ]);

        return NextResponse.json({ message: 'Student deleted successfully' });
    } catch (error: any) {
        console.error('DELETE /api/admin/students/[id] error:', error);
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
