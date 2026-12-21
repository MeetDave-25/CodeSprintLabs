import { publicError } from '@/lib/rate-limit';
import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import {
    checkResume,
    deleteStoredFileIfUnused,
    fileIdFromPath,
    fileResponse,
    loadStoredFile,
    saveResume,
} from '@/lib/stored-files';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Uploads a resume file (multipart field "resume") and makes it the profile resume. */
export async function POST(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

    try {
        const form = await request.formData().catch(() => null);
        const file = form?.get('resume');
        if (!file || typeof file === 'string') {
            return NextResponse.json({ message: 'Choose a resume file to upload' }, { status: 400 });
        }

        const bytes = new Uint8Array(await file.arrayBuffer());
        const checked = checkResume(file.name, bytes);
        if ('error' in checked) {
            return NextResponse.json({ message: checked.error }, { status: 422 });
        }

        const userId = String(authUser.id);
        const previous = await sql`SELECT "resumePath" FROM users WHERE id::text = ${userId} LIMIT 1`;
        const saved = await saveResume(userId, file.name, bytes, checked.mime);

        await sql`
            UPDATE users SET
                "resumePath" = ${saved.path},
                "resumeOriginalName" = ${saved.originalName},
                "resumeGoogleDriveUrl" = NULL,
                "resumeUpdatedAt" = NOW()
            WHERE id::text = ${userId}
        `;
        await deleteStoredFileIfUnused(previous[0]?.resumePath);

        return NextResponse.json({
            status: 'success',
            resumePath: saved.path,
            resumeOriginalName: saved.originalName,
        });
    } catch (error: any) {
        console.error('Resume upload failed:', error);
        return NextResponse.json({ message: 'Failed to upload resume' }, { status: 500 });
    }
}

/** Streams the signed-in user's own profile resume. */
export async function GET(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

    const rows = await sql`SELECT "resumePath" FROM users WHERE id::text = ${String(authUser.id)} LIMIT 1`;
    const id = fileIdFromPath(rows[0]?.resumePath);
    const file = id ? await loadStoredFile(id, 'resume') : null;
    if (!file) return NextResponse.json({ message: 'No uploaded resume' }, { status: 404 });
    return fileResponse(file, request.nextUrl.searchParams.get('download') === '1');
}

export async function DELETE() {
    const authUser = await getAuthUser();
    if (!authUser) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

    try {
        const userId = String(authUser.id);
        const previous = await sql`SELECT "resumePath" FROM users WHERE id::text = ${userId} LIMIT 1`;
        await sql`
            UPDATE users SET
                "resumePath" = NULL, "resumeOriginalName" = NULL,
                "resumeGoogleDriveUrl" = NULL, "resumeUpdatedAt" = NOW()
            WHERE id::text = ${userId}
        `;
        await deleteStoredFileIfUnused(previous[0]?.resumePath);
        return NextResponse.json({ status: 'success' });
    } catch (error: any) {
        return NextResponse.json({ message: 'Failed to delete resume' }, { status: 500 });
    }
}
