import { NextResponse } from 'next/server';
import sql from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type LiveEventKind = 'join' | 'submit' | 'ship' | 'certified';

export interface LiveEvent {
    key: string;
    kind: LiveEventKind;
    name: string;
    task: string | null;
    internshipId: string | null;
    internship: string | null;
    at: string;
}

export interface LiveInternship {
    id: string;
    title: string;
    domain: string | null;
    enrolled: number;
    shipped: number;
}

export interface LiveData {
    totals: { students: number; enrolled: number; shipped: number; shipped24h: number; certified: number };
    internships: LiveInternship[];
    events: LiveEvent[];
    /** Activity count per hour for the last 24 hours, oldest first. */
    hourly: number[];
    serverTime: string;
}

/** Public display name: first name + last initial, never the full name or email. */
function maskName(full: string | null): string {
    const parts = (full ?? '').trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'A student';
    const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1);
    return parts.length > 1 ? `${first} ${parts[parts.length - 1].charAt(0).toUpperCase()}.` : first;
}

const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : new Date(String(d)).toISOString());

export async function GET() {
    try {
        const [totalsRows, internshipRows, eventRows, hourlyRows] = await Promise.all([
            sql`
                SELECT
                    (SELECT COUNT(*) FROM users WHERE role = 'student') AS students,
                    (SELECT COUNT(*) FROM enrollment_requests WHERE status = 'approved') AS enrolled,
                    (SELECT COUNT(*) FROM submissions WHERE status = 'approved') AS shipped,
                    (SELECT COUNT(*) FROM submissions WHERE status = 'approved'
                        AND COALESCE("reviewedAt", updated_at, created_at) >= now() - interval '24 hours') AS shipped24h,
                    (SELECT COUNT(*) FROM certificates) AS certified`,
            sql`
                SELECT i.id::text AS id, i.title, i.domain,
                    (SELECT COUNT(*) FROM enrollment_requests er
                        WHERE er."internshipId" = i.id::text AND er.status = 'approved') AS enrolled,
                    (SELECT COUNT(*) FROM submissions s JOIN tasks t ON t.id::text = s."taskId"
                        WHERE t."internshipId" = i.id::text AND s.status = 'approved') AS shipped
                FROM internships i
                WHERE i."isActive" = true
                ORDER BY enrolled DESC, shipped DESC, i.created_at DESC
                LIMIT 8`,
            sql`
                SELECT * FROM (
                    (SELECT 'ship' AS kind, s.id::text AS id, COALESCE(s."studentName", u.name) AS name, s."taskTitle" AS task,
                            t."internshipId" AS internship_id, i.title AS internship,
                            COALESCE(s."reviewedAt", s.updated_at, s.created_at) AS at
                     FROM submissions s
                     LEFT JOIN users u ON u.id::text = s."studentId"
                     LEFT JOIN tasks t ON t.id::text = s."taskId"
                     LEFT JOIN internships i ON i.id::text = t."internshipId"
                     WHERE s.status = 'approved'
                     ORDER BY at DESC LIMIT 20)
                    UNION ALL
                    (SELECT 'submit', s.id::text, COALESCE(s."studentName", u.name), s."taskTitle",
                            t."internshipId", i.title,
                            COALESCE(s."submittedAt", s.created_at)
                     FROM submissions s
                     LEFT JOIN users u ON u.id::text = s."studentId"
                     LEFT JOIN tasks t ON t.id::text = s."taskId"
                     LEFT JOIN internships i ON i.id::text = t."internshipId"
                     WHERE s.status <> 'rejected'
                     ORDER BY 7 DESC LIMIT 20)
                    UNION ALL
                    (SELECT 'join', er.id::text, COALESCE(er."studentName", u.name), NULL,
                            er."internshipId", COALESCE(i.title, er."internshipTitle"),
                            COALESCE(er."approvedAt", er.updated_at, er.created_at)
                     FROM enrollment_requests er
                     LEFT JOIN users u ON u.id::text = er."userId"
                     LEFT JOIN internships i ON i.id::text = er."internshipId"
                     WHERE er.status = 'approved'
                     ORDER BY 7 DESC LIMIT 20)
                    UNION ALL
                    (SELECT 'certified', c.id::text, COALESCE(c."studentName", u.name), NULL,
                            c."internshipId", COALESCE(c."internshipTitle", c."courseTitle"),
                            COALESCE(c."issueDate", c.created_at)
                     FROM certificates c
                     LEFT JOIN users u ON u.id::text = c."studentId"
                     ORDER BY 7 DESC LIMIT 10)
                ) ev
                WHERE at IS NOT NULL
                ORDER BY at DESC
                LIMIT 30`,
            sql`
                SELECT FLOOR(EXTRACT(EPOCH FROM (now() - ts)) / 3600)::int AS hours_ago, COUNT(*)::int AS c
                FROM (
                    SELECT COALESCE("submittedAt", created_at) AS ts FROM submissions
                    UNION ALL
                    SELECT COALESCE("approvedAt", updated_at, created_at) FROM enrollment_requests WHERE status = 'approved'
                ) a
                WHERE ts >= now() - interval '24 hours'
                GROUP BY 1`,
        ]);

        const t = totalsRows[0] ?? {};
        const hourly = new Array(24).fill(0);
        for (const r of hourlyRows) {
            const ago = Number(r.hours_ago);
            if (ago >= 0 && ago < 24) hourly[23 - ago] += Number(r.c);
        }

        const data: LiveData = {
            totals: {
                students: Number(t.students) || 0,
                enrolled: Number(t.enrolled) || 0,
                shipped: Number(t.shipped) || 0,
                shipped24h: Number(t.shipped24h) || 0,
                certified: Number(t.certified) || 0,
            },
            internships: internshipRows.map((r) => ({
                id: String(r.id),
                title: String(r.title ?? 'Internship'),
                domain: r.domain ? String(r.domain) : null,
                enrolled: Number(r.enrolled) || 0,
                shipped: Number(r.shipped) || 0,
            })),
            events: eventRows.map((r) => ({
                key: `${r.kind}:${r.id}`,
                kind: r.kind as LiveEventKind,
                name: maskName(r.name),
                task: r.task ? String(r.task) : null,
                internshipId: r.internship_id ? String(r.internship_id) : null,
                internship: r.internship ? String(r.internship) : null,
                at: iso(r.at),
            })),
            hourly,
            serverTime: new Date().toISOString(),
        };

        return NextResponse.json(
            { status: 'success', data },
            { headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' } }
        );
    } catch (error) {
        console.error('GET /api/public/live-activity error:', error);
        return NextResponse.json({ status: 'error', message: 'Live activity unavailable' }, { status: 503 });
    }
}
