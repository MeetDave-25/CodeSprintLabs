import sql from '@/lib/db';
import type { Cell, Sheet } from '@/lib/xlsx';

/** Industry mapping: which student works with which company, on which internship and project. */

export interface MappingRow {
    userId: string;
    internshipId: string;
    name: string;
    enrollmentNumber: string;
    rollNumber: string;
    collegeKey: string;
    college: string;
    university: string;
    course: string;
    year: string;
    email: string;
    phone: string;
    city: string;
    company: string;
    internship: string;
    domain: string;
    projects: string;
    projectRole: string;
    mode: string;
    location: string;
    duration: string;
    startDate: Date | null;
    endDate: Date | null;
    completed: boolean;
    marks: number | null;
}

export interface MappingFilter {
    internshipId?: string | null;
    college?: string | null;
    status?: string | null;
}

const LJ = 'ljcollegecomputerapplication';

/**
 * Students type their college by hand, so one college arrives in many spellings
 * ("LJ", "L.J.", "L J Collage of Computer Applications"). This gives them one key.
 */
export function collegeKey(name: string): string {
    const key = name
        .toLowerCase()
        .replace(/coll?a+ge/g, 'college')
        .replace(/applications\b/g, 'application')
        .replace(/\bgujrat\b|\bgujarati\b/g, 'gujarat')
        .replace(/\b(of|the)\b/g, '')
        .replace(/[^\p{L}\p{N}]/gu, '');
    if (key === 'ljcollege' || key === 'ljcca' || /^lj.*computer/.test(key)) return LJ;
    return key;
}

const tidy = (name: string) =>
    name
        .replace(/coll?a+ge/gi, (w) => (w === w.toUpperCase() ? 'COLLEGE' : 'College'))
        .replace(/(^|\s)(?!(?:of|the|and|for)\s)(\p{Ll})/gu, (_, space, letter) => space + letter.toUpperCase());

/** One name to show for each key: the spelling most students used, preferring one that is not all capitals. */
function displayNames(names: string[]): Map<string, string> {
    const byKey = new Map<string, Map<string, number>>();
    for (const raw of names) {
        const name = raw.replace(/\s+/g, ' ').trim();
        if (!name) continue;
        const spellings = byKey.get(collegeKey(name)) || new Map<string, number>();
        spellings.set(name, (spellings.get(name) || 0) + 1);
        byKey.set(collegeKey(name), spellings);
    }
    const plain = (s: string) => (s === s.toUpperCase() || s === s.toLowerCase() ? 0 : 1);
    const out = new Map<string, string>();
    byKey.forEach((spellings, key) => {
        const best = Array.from(spellings).sort((a, b) => plain(b[0]) - plain(a[0]) || b[1] - a[1])[0][0];
        out.set(key, key === LJ ? 'L J College of Computer Application' : tidy(best));
    });
    return out;
}

const toDate = (v: any): Date | null => {
    const d = v ? new Date(v) : null;
    return d && !Number.isNaN(d.getTime()) ? d : null;
};

/** Every approved, completion-requested or completed enrollment. Details missing from the application come from the student's profile. */
export async function loadMapping(): Promise<MappingRow[]> {
    const rows = await sql`
        SELECT e."userId"::text AS "userId", e."internshipId"::text AS "internshipId", e.status, e.marks,
            e."startDate", e."endDate", e."studentUniversity", e."studentYear",
            COALESCE(NULLIF(TRIM(u.name), ''), e."studentName", '') AS name,
            COALESCE(NULLIF(TRIM(u.email), ''), e."studentEmail", '') AS email,
            COALESCE(NULLIF(TRIM(e."studentPhone"), ''), u.phone, '') AS phone,
            COALESCE(NULLIF(TRIM(e."studentCity"), ''), u.city, '') AS city,
            COALESCE(NULLIF(TRIM(e."studentCollegeName"), ''), NULLIF(TRIM(e."organizationName"), ''), u."collegeName", '') AS college,
            COALESCE(NULLIF(TRIM(e."studentCourse"), ''), u.course, '') AS course,
            COALESCE(NULLIF(TRIM(e."studentEnrollmentNumber"), ''), u."enrollmentNumber", '') AS "enrollmentNumber",
            COALESCE(NULLIF(TRIM(e."studentRollNumber"), ''), u."rollNumber", '') AS "rollNumber",
            COALESCE(i.title, e."internshipTitle", 'Internship #' || e."internshipId"::text) AS internship,
            COALESCE(i.domain, e."internshipDomain", '') AS domain,
            COALESCE(i.duration, e."internshipDuration", '') AS duration,
            i."companyName" AS company, i.type AS mode, i.location,
            p.titles AS projects, p.roles AS "projectRole"
        FROM enrollment_requests e
        LEFT JOIN users u ON u.id::text = e."userId"::text
        LEFT JOIN internships i ON i.id::text = e."internshipId"::text
        LEFT JOIN (
            SELECT pm."userId", ip."internshipId",
                STRING_AGG(ip.title, ', ' ORDER BY ip.id) AS titles,
                STRING_AGG(NULLIF(TRIM(pm.role), ''), ', ' ORDER BY ip.id) AS roles
            FROM internship_project_members pm
            JOIN internship_projects ip ON ip.id = pm."projectId"
            GROUP BY pm."userId", ip."internshipId"
        ) p ON p."userId" = e."userId"::text AND p."internshipId" = e."internshipId"::text
        WHERE e.status IN ('approved', 'completion_requested', 'completed')
    `;
    const colleges = displayNames(rows.map((r: any) => r.college));
    const universities = displayNames(rows.map((r: any) => r.studentUniversity || ''));
    const text = (v: any) => String(v ?? '').trim();

    return rows
        .map((r: any): MappingRow => {
            const key = collegeKey(r.college);
            return {
                userId: r.userId,
                internshipId: r.internshipId,
                name: text(r.name).replace(/\s+/g, ' '),
                enrollmentNumber: text(r.enrollmentNumber),
                rollNumber: text(r.rollNumber),
                collegeKey: key,
                college: colleges.get(key) || '',
                university: universities.get(collegeKey(r.studentUniversity || '')) || '',
                course: text(r.course),
                year: text(r.studentYear),
                email: text(r.email),
                phone: text(r.phone),
                city: text(r.city),
                company: text(r.company).replace(/^(codesprint\s*labs)?$/i, 'CodeSprint Labs'),
                internship: text(r.internship),
                domain: text(r.domain),
                projects: text(r.projects),
                projectRole: text(r.projectRole),
                mode: text(r.mode),
                location: text(r.location),
                duration: text(r.duration),
                startDate: toDate(r.startDate),
                endDate: toDate(r.endDate),
                completed: r.status === 'completed',
                marks: r.marks === null || r.marks === undefined ? null : Number(r.marks),
            };
        })
        .sort((a, b) =>
            a.internship.localeCompare(b.internship) ||
            a.name.localeCompare(b.name, 'en', { sensitivity: 'base' })
        );
}

export function filterMapping(rows: MappingRow[], f: MappingFilter): MappingRow[] {
    return rows.filter((r) =>
        (!f.internshipId || r.internshipId === f.internshipId) &&
        (!f.college || r.collegeKey === f.college) &&
        (!f.status || r.completed === (f.status === 'completed'))
    );
}

const COLUMNS: { header: string; width: number; value: (r: MappingRow, i: number) => Cell }[] = [
    { header: 'Sr. No.', width: 7, value: (_, i) => i + 1 },
    { header: 'Student Name', width: 28, value: (r) => r.name },
    { header: 'Enrollment No.', width: 18, value: (r) => r.enrollmentNumber },
    { header: 'Roll No.', width: 12, value: (r) => r.rollNumber },
    { header: 'College / Organisation', width: 34, value: (r) => r.college },
    { header: 'University', width: 22, value: (r) => r.university },
    { header: 'Course', width: 16, value: (r) => r.course },
    { header: 'Year', width: 12, value: (r) => r.year },
    { header: 'Email', width: 32, value: (r) => r.email },
    { header: 'Phone', width: 16, value: (r) => r.phone },
    { header: 'City', width: 14, value: (r) => r.city },
    { header: 'Company', width: 22, value: (r) => r.company },
    { header: 'Internship', width: 36, value: (r) => r.internship },
    { header: 'Domain', width: 16, value: (r) => r.domain },
    { header: 'Project', width: 34, value: (r) => r.projects },
    { header: 'Project Role', width: 18, value: (r) => r.projectRole },
    { header: 'Mode', width: 11, value: (r) => r.mode },
    { header: 'Location', width: 20, value: (r) => r.location },
    { header: 'Duration', width: 12, value: (r) => r.duration },
    { header: 'Start Date', width: 14, value: (r) => r.startDate },
    { header: 'End Date', width: 14, value: (r) => r.endDate },
    { header: 'Status', width: 12, value: (r) => (r.completed ? 'Completed' : 'Ongoing') },
    { header: 'Marks (out of 50)', width: 11, value: (r) => r.marks },
];

export function mappingSheets(rows: MappingRow[], subtitle: string): Sheet[] {
    const summary = new Map<string, { row: MappingRow; total: number; completed: number }>();
    for (const r of rows) {
        const key = `${r.company}\n${r.internshipId}\n${r.collegeKey}`;
        const s = summary.get(key) || { row: r, total: 0, completed: 0 };
        s.total++;
        if (r.completed) s.completed++;
        summary.set(key, s);
    }
    return [
        {
            name: 'Industry Mapping',
            title: 'Industry Mapping',
            subtitle,
            columns: COLUMNS.map(({ header, width }) => ({ header, width })),
            rows: rows.map((r, i) => COLUMNS.map((c) => c.value(r, i))),
        },
        {
            name: 'Summary',
            title: 'Industry Mapping: Summary',
            subtitle: `${subtitle}. A student in two internships is counted in both.`,
            columns: [
                { header: 'Company', width: 34 }, { header: 'Internship', width: 46 }, { header: 'College / Organisation', width: 38 },
                { header: 'Students', width: 12 }, { header: 'Ongoing', width: 12 }, { header: 'Completed', width: 12 },
            ],
            rows: Array.from(summary.values()).sort((a, b) => a.row.company.localeCompare(b.row.company)).map((s) => [
                s.row.company, s.row.internship, s.row.college || 'Not given', s.total, s.total - s.completed, s.completed,
            ]),
        },
    ];
}
