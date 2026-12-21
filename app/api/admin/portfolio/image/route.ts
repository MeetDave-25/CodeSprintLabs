import { NextRequest, NextResponse } from 'next/server';
import { getAuthUser } from '@/lib/auth-server';
import { checkImage, savePublicImage } from '@/lib/stored-files';
import { publicError } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Uploads a cover image (multipart field "image") and returns its public URL. */
export async function POST(request: NextRequest) {
    const authUser = await getAuthUser();
    if (!authUser || authUser.role !== 'admin') {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        const form = await request.formData().catch(() => null);
        const file = form?.get('image');
        if (!file || typeof file === 'string') {
            return NextResponse.json({ message: 'Choose an image to upload' }, { status: 400 });
        }
        const bytes = new Uint8Array(await file.arrayBuffer());
        const checked = checkImage(bytes);
        if ('error' in checked) return NextResponse.json({ message: checked.error }, { status: 422 });
        const url = await savePublicImage(String(authUser.id), file.name, bytes, checked.mime);
        return NextResponse.json({ status: 'success', url });
    } catch (error: any) {
        console.error('Portfolio image upload failed:', error);
        return NextResponse.json({ message: 'Failed to upload image' }, { status: 500 });
    }
}
