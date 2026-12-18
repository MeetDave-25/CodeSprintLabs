import sql from '@/lib/db';
import { randomUUID } from 'crypto';

/**
 * Small uploaded files (resumes) kept in Postgres, so uploads work on Vercel
 * without a separate storage service. A file is referenced from other tables
 * as `db:<id>` in their "resumePath" column.
 */

/** Vercel rejects request bodies over ~4.5 MB, so keep uploads under that. */
export const MAX_RESUME_BYTES = 4 * 1024 * 1024;

const RESUME_TYPES: Record<string, string> = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export const DB_FILE_PREFIX = 'db:';

let ensured = false;

export async function ensureStoredFilesSchema() {
    if (ensured) return;
    await sql`
        CREATE TABLE IF NOT EXISTS stored_files (
            id TEXT PRIMARY KEY,
            "userId" TEXT NOT NULL,
            kind TEXT NOT NULL,
            "originalName" TEXT NOT NULL,
            "mimeType" TEXT NOT NULL,
            size INTEGER NOT NULL,
            data TEXT NOT NULL,
            created_at TIMESTAMPTZ DEFAULT NOW()
        )
    `;
    await sql`CREATE INDEX IF NOT EXISTS stored_files_user_idx ON stored_files ("userId")`;
    ensured = true;
}

export function fileIdFromPath(path: string | null | undefined): string | null {
    if (!path || !path.startsWith(DB_FILE_PREFIX)) return null;
    const id = path.slice(DB_FILE_PREFIX.length);
    return /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

/** Checks type and size by extension and magic bytes. Returns the MIME type or an error message. */
export function checkResume(name: string, bytes: Uint8Array): { mime: string } | { error: string } {
    if (bytes.length === 0) return { error: 'The file is empty' };
    if (bytes.length > MAX_RESUME_BYTES) return { error: 'Resume must be 4 MB or smaller' };
    const ext = (name.split('.').pop() || '').toLowerCase();
    const mime = RESUME_TYPES[ext];
    if (!mime) return { error: 'Resume must be a PDF, DOC or DOCX file' };

    const head = Array.from(bytes.slice(0, 4));
    const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46; // %PDF
    const isZip = head[0] === 0x50 && head[1] === 0x4b; // PK (docx)
    const isOle = head[0] === 0xd0 && head[1] === 0xcf && head[2] === 0x11 && head[3] === 0xe0; // .doc
    if ((ext === 'pdf' && !isPdf) || (ext === 'docx' && !isZip) || (ext === 'doc' && !isOle)) {
        return { error: 'The file content does not match its extension' };
    }
    return { mime };
}

function safeName(name: string) {
    return name.replace(/[^\w.\- ()]+/g, '_').slice(0, 120) || 'resume';
}

/** Stores a resume and returns its `db:<id>` path. */
export async function saveResume(userId: string, name: string, bytes: Uint8Array, mime: string) {
    await ensureStoredFilesSchema();
    const id = randomUUID();
    const originalName = safeName(name);
    await sql`
        INSERT INTO stored_files (id, "userId", kind, "originalName", "mimeType", size, data)
        VALUES (${id}, ${userId}, 'resume', ${originalName}, ${mime}, ${bytes.length},
                ${Buffer.from(bytes).toString('base64')})
    `;
    return { path: `${DB_FILE_PREFIX}${id}`, originalName };
}

export async function loadStoredFile(id: string) {
    await ensureStoredFilesSchema();
    const rows = await sql`SELECT * FROM stored_files WHERE id = ${id} LIMIT 1`;
    if (rows.length === 0) return null;
    const r = rows[0];
    return {
        id: r.id as string,
        userId: String(r.userId),
        originalName: r.originalName as string,
        mimeType: r.mimeType as string,
        bytes: Buffer.from(r.data as string, 'base64'),
    };
}

/** Deletes a stored file unless an enrollment request still points at it. */
export async function deleteStoredFileIfUnused(path: string | null | undefined) {
    const id = fileIdFromPath(path);
    if (!id) return;
    await ensureStoredFilesSchema();
    await sql`
        DELETE FROM stored_files f
        WHERE f.id = ${id}
          AND NOT EXISTS (SELECT 1 FROM enrollment_requests e WHERE e."resumePath" = ${path})
          AND NOT EXISTS (SELECT 1 FROM users u WHERE u."resumePath" = ${path})
    `;
}

/** A binary response for a stored file, shown inline or as a download. */
export function fileResponse(file: { originalName: string; mimeType: string; bytes: Buffer }, download: boolean) {
    const disposition = `${download ? 'attachment' : 'inline'}; filename="${file.originalName.replace(/"/g, '')}"`;
    return new Response(new Uint8Array(file.bytes), {
        status: 200,
        headers: {
            'Content-Type': file.mimeType,
            'Content-Length': String(file.bytes.length),
            'Content-Disposition': disposition,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}
