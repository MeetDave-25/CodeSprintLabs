import { publicError } from '@/lib/rate-limit';
import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { ensureLifecycleSchema } from '@/lib/enrollment-lifecycle';
import {
    ensureInternshipProjectsSchema,
    loadProjects,
    loadStudentProgress,
} from '@/lib/internship-projects';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Projects, tasks and every enrolled student's task-by-task progress for one internship. */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    try {
        await Promise.all([ensureInternshipProjectsSchema(), ensureLifecycleSchema()]);
        const internshipId = String(params.id);
        const [projects, progress] = await Promise.all([
            loadProjects(internshipId),
            loadStudentProgress(internshipId),
        ]);
        return NextResponse.json({
            status: 'success',
            data: { projects, tasks: progress.tasks, students: progress.students },
        });
    } catch (error: any) {
        console.error('Workspace load failed:', error);
        return NextResponse.json({ message: 'Failed to load internship workspace' }, { status: 500 });
    }
}
