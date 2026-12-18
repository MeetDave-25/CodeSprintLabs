import sql from '@/lib/db';

/** Statuses that count as "enrolled" (approved and still in, or finished). */
const ENROLLED = ['approved', 'completion_requested', 'completed'];

/** Real number of enrolled students per internship id, counted from enrollment requests. */
export async function enrolledCounts(internshipIds: (string | number)[]): Promise<Map<string, number>> {
    const ids = Array.from(new Set(internshipIds.map(String)));
    const map = new Map<string, number>();
    if (ids.length === 0) return map;
    const rows = await sql`
        SELECT "internshipId"::text AS id, COUNT(DISTINCT "userId")::int AS n
        FROM enrollment_requests
        WHERE "internshipId"::text = ANY(${ids}) AND status = ANY(${ENROLLED})
        GROUP BY 1
    `;
    for (const r of rows as any[]) map.set(String(r.id), Number(r.n) || 0);
    return map;
}
