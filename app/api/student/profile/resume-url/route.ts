import { NextRequest, NextResponse } from 'next/server';
import sql from '@/lib/db';
import { getAuthUser } from '@/lib/auth-server';
import { deleteStoredFileIfUnused } from '@/lib/stored-files';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Saves a shareable link (Google Drive etc.) as the profile resume. */
export async function POST(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser) return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => ({}));
    const url = String(body?.url || '').trim();
    if (!/^https:\/\/\S+$/i.test(url) || url.length > 500) {
        return NextResponse.json({ message: 'Enter a valid https:// link to your resume' }, { status: 422 });
    }

    try {
        const userId = String(authUser.id);
        const previous = await sql`SELECT "resumePath" FROM users WHERE id::text = ${userId} LIMIT 1`;
        await sql`
            UPDATE users SET
                "resumeGoogleDriveUrl" = ${url}, "resumePath" = NULL,
                "resumeOriginalName" = NULL, "resumeUpdatedAt" = NOW()
            WHERE id::text = ${userId}
        `;
        await deleteStoredFileIfUnused(previous[0]?.resumePath);
        return NextResponse.json({ status: 'success', resumeGoogleDriveUrl: url });
    } catch (error: any) {
        return NextResponse.json({ message: 'Failed to save resume link' }, { status: 500 });
    }
}
