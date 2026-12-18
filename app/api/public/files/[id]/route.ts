import { NextRequest, NextResponse } from 'next/server';
import { loadStoredFile } from '@/lib/stored-files';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Serves public images (portfolio covers) only. Resumes are never served here. */
export async function GET(_request: NextRequest, { params }: { params: { id: string } }) {
    if (!/^[0-9a-f-]{36}$/i.test(params.id)) {
        return NextResponse.json({ message: 'Not found' }, { status: 404 });
    }
    const file = await loadStoredFile(params.id, 'portfolio-image').catch(() => null);
    if (!file) return NextResponse.json({ message: 'Not found' }, { status: 404 });
    return new Response(new Uint8Array(file.bytes), {
        headers: {
            'Content-Type': file.mimeType,
            'Content-Length': String(file.bytes.length),
            // Ids are random and files never change, so caching for a long time is safe.
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}
