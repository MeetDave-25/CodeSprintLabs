import sql from '@/lib/db';

/** Is the free internship period open? Switched in Admin > Settings. Closed unless an admin opened it. */
export async function freeInternshipsOpen(): Promise<boolean> {
    const rows = await sql`SELECT value FROM settings WHERE key = 'free_internships_open' LIMIT 1`;
    return rows[0]?.value === 'true';
}

/** Internships with a fee always take applications; free ones only while the free period is open. */
export const takesApplications = (price: unknown, freeOpen: boolean) => Number(price) > 0 || freeOpen;
