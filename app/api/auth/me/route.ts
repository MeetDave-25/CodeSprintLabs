import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { verifyJwt, ensurePasswordChangedColumn, isTokenRevoked } from '@/lib/auth-server';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const authHeader = request.headers.get('authorization');
        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return NextResponse.json(
                { message: 'Unauthenticated.' },
                { status: 401 }
            );
        }

        const token = authHeader.substring(7);
        const payload = verifyJwt(token);
        if (!payload || !payload.id) {
            return NextResponse.json(
                { message: 'Unauthenticated or token expired.' },
                { status: 401 }
            );
        }

        await ensurePasswordChangedColumn();
        const users = await sql`
            SELECT id, name, email, role, phone, location, city, bio, skills, avatar,
                   "collegeName", course, "enrollmentNumber", "rollNumber",
                   "enrolledInternships", "enrolledCourses", "joinedDate",
                   status, "totalPoints", "tasksCompleted", "coursesCompleted",
                   "resumePath", "resumeOriginalName", "resumeGoogleDriveUrl", "passwordChangedAt"
            FROM users
            WHERE id = ${payload.id}
            LIMIT 1
        `;

        if (!users || users.length === 0) {
            return NextResponse.json(
                { message: 'User not found.' },
                { status: 404 }
            );
        }

        const user = users[0];
        if (isTokenRevoked(payload, user)) {
            return NextResponse.json({ message: 'Unauthenticated or token expired.' }, { status: 401 });
        }
        delete user.passwordChangedAt;
        return NextResponse.json({
            user: {
                ...user,
                id: String(user.id),
                totalPoints: Number(user.totalPoints) || 0,
                tasksCompleted: Number(user.tasksCompleted) || 0,
                coursesCompleted: Number(user.coursesCompleted) || 0,
            },
        });
    } catch (error: any) {
        console.error('API /auth/me error:', error);
        return NextResponse.json(
            { message: 'Failed to retrieve user: ' + publicError(error) },
            { status: 500 }
        );
    }
}

