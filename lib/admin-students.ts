import { randomBytes } from 'node:crypto';

/** Fields an admin may set on a student account. */
export interface StudentInput {
    name?: string;
    email?: string;
    phone?: string | null;
    city?: string | null;
    collegeName?: string | null;
    course?: string | null;
    enrollmentNumber?: string | null;
    rollNumber?: string | null;
    bio?: string | null;
    status?: 'active' | 'inactive' | 'blocked';
    totalPoints?: number;
    password?: string;
}

export const STUDENT_STATUSES = ['active', 'inactive', 'blocked'] as const;

const TEXT_LIMITS: Record<string, number> = {
    city: 100,
    collegeName: 200,
    course: 150,
    enrollmentNumber: 60,
    rollNumber: 60,
    bio: 2000,
};

/**
 * Validates an admin's create/update body. With `requireCore`, name and email are required.
 * Only keys present in the body are returned, so updates change just what was sent.
 */
export function parseStudentInput(body: any, requireCore: boolean): { data: StudentInput } | { error: string } {
    const data: StudentInput = {};
    const has = (k: string) => body && Object.prototype.hasOwnProperty.call(body, k);

    if (has('name') || requireCore) {
        const name = typeof body.name === 'string' ? body.name.trim() : '';
        if (name.length < 2 || name.length > 100) return { error: 'Name must be 2 to 100 characters.' };
        data.name = name;
    }
    if (has('email') || requireCore) {
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return { error: 'Please enter a valid email address.' };
        data.email = email;
    }
    if (has('phone')) {
        const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
        if (phone && !/^[+\d\s()-]{6,20}$/.test(phone)) return { error: 'Please enter a valid phone number.' };
        data.phone = phone || null;
    }
    for (const [k, max] of Object.entries(TEXT_LIMITS)) {
        if (!has(k)) continue;
        const v = body[k] == null ? '' : String(body[k]).trim();
        if (v.length > max) return { error: `${k} is too long (max ${max} characters).` };
        (data as any)[k] = v || null;
    }
    if (has('status')) {
        if (!STUDENT_STATUSES.includes(body.status)) return { error: 'Status must be active, inactive or blocked.' };
        data.status = body.status;
    }
    if (has('totalPoints') && body.totalPoints !== '' && body.totalPoints != null) {
        const p = Number(body.totalPoints);
        if (!Number.isInteger(p) || p < 0 || p > 1_000_000) return { error: 'Points must be a whole number from 0 to 1,000,000.' };
        data.totalPoints = p;
    }
    if (has('password') && body.password) {
        if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 72) {
            return { error: 'Password must be 8 to 72 characters.' };
        }
        data.password = body.password;
    }
    return { data };
}

/** Readable random password (no look-alike characters) for admin-created accounts. */
export function generatePassword(length = 12): string {
    const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
    const bytes = randomBytes(length);
    let out = '';
    for (let i = 0; i < length; i++) out += chars[bytes[i] % chars.length];
    return out;
}

/** Columns returned to the admin UI for a student. */
export function shapeStudent(s: any) {
    return {
        ...s,
        id: String(s.id),
        phone: s.phone || '',
        totalPoints: Number(s.totalPoints) || 0,
        tasksCompleted: Number(s.tasksCompleted) || 0,
        coursesCompleted: Number(s.coursesCompleted) || 0,
    };
}
