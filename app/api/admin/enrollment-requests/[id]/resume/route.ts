import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { deleteStoredFileIfUnused, fileIdFromPath, fileResponse, loadStoredFile } from '@/lib/stored-files';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET — return redirect URL for the resume (Cloudinary or Google Drive)
export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const rows = await sql`
            SELECT "resumeGoogleDriveUrl", "resumeCloudinaryUrl", "resumePath", "resumeOriginalName"
            FROM enrollment_requests WHERE id = ${params.id} LIMIT 1
        `;

        if (!rows || rows.length === 0) {
            return NextResponse.json({ message: 'Enrollment request not found' }, { status: 404 });
        }

        const r = rows[0];
        const fileId = fileIdFromPath(r.resumePath);
        if (fileId) {
            const file = await loadStoredFile(fileId, 'resume');
            if (file) return fileResponse(file, true);
        }
        const url = r.resumeGoogleDriveUrl || r.resumeCloudinaryUrl;

        if (url) {
            return NextResponse.json({ status: 'redirect', url });
        }

        return NextResponse.json({ message: 'No resume attached to this request' }, { status: 404 });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}

// DELETE — clear all resume fields
export async function DELETE(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authUser = await getAuthUser();
        if (!authUser || authUser.role !== 'admin') {
            return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
        }

        const prev = await sql`SELECT "resumePath" FROM enrollment_requests WHERE id = ${params.id} LIMIT 1`;
        await sql`
            UPDATE enrollment_requests SET
                "resumePath" = NULL,
                "resumeOriginalName" = NULL,
                "resumeCloudinaryUrl" = NULL,
                "resumeGoogleDriveUrl" = NULL,
                updated_at = NOW()
            WHERE id = ${params.id}
        `;
        await deleteStoredFileIfUnused(prev[0]?.resumePath);

        return NextResponse.json({ status: 'success', message: 'Resume cleared successfully' });
    } catch (error: any) {
        return NextResponse.json({ message: 'Internal server error' }, { status: 500 });
    }
}
