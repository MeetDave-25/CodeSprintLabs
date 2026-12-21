import sql from '@/lib/db';
import { timelineOf } from '@/lib/internship-timeline';

/**
 * Projects inside an internship. Admins create projects for an internship and
 * assign enrolled students to them as team members.
 */
export type ProjectStatus = 'planning' | 'active' | 'review' | 'completed';
export const PROJECT_STATUSES: ProjectStatus[] = ['planning', 'active', 'review', 'completed'];

/** Enrollment statuses that count as "enrolled in the internship". */
export const ENROLLED_STATUSES = ['approved', 'completion_requested', 'completed'];

export function isProjectStatus(v: any): v is ProjectStatus {
    return PROJECT_STATUSES.includes(v);
}

let ensured = false;

/** Creates the project tables on first use. Safe to call repeatedly. */
export async function ensureInternshipProjectsSchema() {
    if (ensured) return;
    await sql`
        CREATE TABLE IF NOT EXISTS internship_projects (
            id SERIAL PRIMARY KEY,
            "internshipId" TEXT NOT NULL,
            title TEXT NOT NULL,
            description TEXT,
            status TEXT NOT NULL DEFAULT 'planning',
            "techStack" TEXT,
            "repoUrl" TEXT,
            "dueDate" TIMESTAMPTZ,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            updated_at TIMESTAMPTZ DEFAULT NOW()
        )
    `;
    await sql`
        CREATE INDEX IF NOT EXISTS internship_projects_internship_idx
        ON internship_projects ("internshipId")
    `;
    await sql`
        CREATE TABLE IF NOT EXISTS internship_project_members (
            id SERIAL PRIMARY KEY,
            "projectId" INTEGER NOT NULL REFERENCES internship_projects(id) ON DELETE CASCADE,
            "userId" TEXT NOT NULL,
            role TEXT,
            created_at TIMESTAMPTZ DEFAULT NOW(),
            UNIQUE ("projectId", "userId")
        )
    `;
    // A task may belong to one project (team). NULL = for everyone in the internship.
    await sql`ALTER TABLE tasks ADD COLUMN IF NOT EXISTS "projectId" INTEGER`;
    await sql`CREATE INDEX IF NOT EXISTS tasks_project_idx ON tasks ("projectId")`;
    ensured = true;
}

/** Checks that a project exists and belongs to the internship. Returns its id or null. */
export async function projectIdForInternship(projectId: any, internshipId: any): Promise<number | null | 'invalid'> {
    if (projectId === undefined || projectId === null || String(projectId).trim() === '') return null;
    const pid = Number(projectId);
    if (!Number.isInteger(pid) || !internshipId) return 'invalid';
    const rows = await sql`
        SELECT id FROM internship_projects WHERE id = ${pid} AND "internshipId" = ${String(internshipId)} LIMIT 1
    `;
    return rows.length ? pid : 'invalid';
}

export interface ProjectInput {
    title: string;
    description: string | null;
    status: ProjectStatus;
    techStack: string | null;
    repoUrl: string | null;
    dueDate: string | null;
    members: { userId: string; role: string | null }[];
}

function clean(v: any, max: number): string | null {
    if (v === undefined || v === null) return null;
    const s = String(v).trim().slice(0, max);
    return s || null;
}

/** Validates and normalises a create/update payload. */
export function validateProject(body: any): { ok: true; value: ProjectInput } | { ok: false; message: string } {
    const title = clean(body?.title, 160);
    if (!title) return { ok: false, message: 'Project title is required' };

    const status = isProjectStatus(body?.status) ? body.status : 'planning';

    const repoUrl = clean(body?.repoUrl, 500);
    if (repoUrl && !/^https?:\/\/\S+$/i.test(repoUrl)) {
        return { ok: false, message: 'Repository link must start with http:// or https://' };
    }

    let dueDate: string | null = clean(body?.dueDate, 40);
    if (dueDate && Number.isNaN(new Date(dueDate).getTime())) {
        return { ok: false, message: 'Due date is not a valid date' };
    }

    const seen = new Set<string>();
    const members: ProjectInput['members'] = [];
    if (Array.isArray(body?.members)) {
        for (const m of body.members.slice(0, 200)) {
            const userId = clean(m?.userId, 40);
            if (!userId || seen.has(userId)) continue;
            seen.add(userId);
            members.push({ userId, role: clean(m?.role, 60) });
        }
    }

    return {
        ok: true,
        value: {
            title,
            description: clean(body?.description, 4000),
            status,
            techStack: clean(body?.techStack, 300),
            repoUrl,
            dueDate,
            members,
        },
    };
}

/** User ids currently enrolled in the internship. */
export async function enrolledUserIds(internshipId: string): Promise<Set<string>> {
    const rows = await sql`
        SELECT DISTINCT "userId" FROM enrollment_requests
        WHERE "internshipId" = ${internshipId}
          AND status = ANY(${ENROLLED_STATUSES})
    `;
    return new Set(rows.map((r: any) => String(r.userId)));
}

/** Replaces a project's member list. Only enrolled students are kept. */
export async function setProjectMembers(
    projectId: number,
    internshipId: string,
    members: ProjectInput['members'],
) {
    const allowed = await enrolledUserIds(internshipId);
    const valid = members.filter((m) => allowed.has(m.userId));
    const ids = valid.map((m) => m.userId);

    await sql`
        DELETE FROM internship_project_members
        WHERE "projectId" = ${projectId}
          AND NOT ("userId" = ANY(${ids}))
    `;
    for (const m of valid) {
        await sql`
            INSERT INTO internship_project_members ("projectId", "userId", role)
            VALUES (${projectId}, ${m.userId}, ${m.role})
            ON CONFLICT ("projectId", "userId") DO UPDATE SET role = EXCLUDED.role
        `;
    }
    return valid.length;
}

/** Loads every project of an internship with its members. */
export async function loadProjects(internshipId: string) {
    const projects = await sql`
        SELECT * FROM internship_projects
        WHERE "internshipId" = ${internshipId}
        ORDER BY created_at DESC
    `;
    if (projects.length === 0) return [];

    const ids = projects.map((p: any) => p.id);
    const members = await sql`
        SELECT m."projectId", m."userId", m.role,
               COALESCE(u.name, e."studentName", 'Student') AS name,
               COALESCE(u.email, e."studentEmail") AS email
        FROM internship_project_members m
        LEFT JOIN users u ON u.id::text = m."userId"
        LEFT JOIN LATERAL (
            SELECT "studentName", "studentEmail" FROM enrollment_requests
            WHERE "userId" = m."userId" AND "internshipId" = ${internshipId}
            ORDER BY created_at DESC LIMIT 1
        ) e ON true
        WHERE m."projectId" = ANY(${ids})
        ORDER BY m.created_at ASC
    `;

    return projects.map((p: any) => ({
        id: p.id,
        internshipId: p.internshipId,
        title: p.title,
        description: p.description,
        status: p.status,
        techStack: p.techStack,
        repoUrl: p.repoUrl,
        dueDate: p.dueDate,
        created_at: p.created_at,
        updated_at: p.updated_at,
        members: members
            .filter((m: any) => m.projectId === p.id)
            .map((m: any) => ({ userId: String(m.userId), role: m.role, name: m.name, email: m.email })),
    }));
}

/** Enrolled students with their status on every task of the internship. */
export async function loadStudentProgress(internshipId: string) {
    const tasks = await sql`
        SELECT t.id, t.title, t."dayNumber", t.points, t.difficulty, t."projectId", ip.title AS "projectTitle"
        FROM tasks t
        LEFT JOIN internship_projects ip ON ip.id = t."projectId"
        WHERE t."internshipId" = ${internshipId}
        ORDER BY t."dayNumber" ASC NULLS LAST, t.created_at ASC
    `;

    // Which students are on which project team (for project-only tasks).
    const memberRows = await sql`
        SELECT m."projectId", m."userId" FROM internship_project_members m
        JOIN internship_projects p ON p.id = m."projectId"
        WHERE p."internshipId" = ${internshipId}
    `;
    const memberSet = new Set(memberRows.map((m: any) => `${m.projectId}:${m.userId}`));
    const assignedTo = (t: any, uid: string) => t.projectId === null || t.projectId === undefined || memberSet.has(`${t.projectId}:${uid}`);

    const students = await sql`
        SELECT DISTINCT ON (e."userId")
               e.id AS "enrollmentId", e."userId", e.status, e."approvedAt",
               e."startDate", e."endDate", e."plannedEndDate", i.duration,
               COALESCE(u.name, e."studentName", 'Student') AS name,
               COALESCE(u.email, e."studentEmail") AS email,
               COALESCE(e."studentCollegeName", u."collegeName", e."organizationName") AS college
        FROM enrollment_requests e
        LEFT JOIN users u ON u.id::text = e."userId"
        LEFT JOIN internships i ON i.id::text = e."internshipId"
        WHERE e."internshipId" = ${internshipId}
          AND e.status = ANY(${ENROLLED_STATUSES})
        ORDER BY e."userId", e.created_at DESC
    `;

    const taskIds = tasks.map((t: any) => String(t.id));
    const userIds = students.map((s: any) => String(s.userId));

    const subs = taskIds.length && userIds.length
        ? await sql`
            SELECT DISTINCT ON (s."studentId", s."taskId")
                   s.id, s."studentId", s."taskId", s.status, s."submittedAt",
                   s."reviewedAt", s."pointsAwarded", s."githubLink", s."fileUrl", s.feedback
            FROM submissions s
            WHERE s."taskId" = ANY(${taskIds})
              AND s."studentId" = ANY(${userIds})
            ORDER BY s."studentId", s."taskId", s.created_at DESC
        `
        : [];

    const byKey = new Map<string, any>();
    for (const s of subs as any[]) byKey.set(`${s.studentId}:${s.taskId}`, s);

    return {
        tasks: tasks.map((t: any) => ({
            id: String(t.id),
            title: t.title,
            dayNumber: t.dayNumber,
            points: t.points,
            difficulty: t.difficulty,
            projectId: t.projectId ?? null,
            projectTitle: t.projectTitle ?? null,
        })),
        students: students
            .map((st: any) => {
                const uid = String(st.userId);
                const progress = tasks.map((t: any) => {
                    const tid = String(t.id);
                    const s = byKey.get(`${uid}:${tid}`);
                    if (!assignedTo(t, uid) && !s) {
                        return { taskId: tid, status: 'not_assigned', submissionId: null, submittedAt: null, reviewedAt: null, pointsAwarded: null, githubLink: null, fileUrl: null, feedback: null };
                    }
                    return {
                        taskId: tid,
                        status: s ? (s.status || 'pending') : 'not_started',
                        submissionId: s?.id ?? null,
                        submittedAt: s?.submittedAt ?? null,
                        reviewedAt: s?.reviewedAt ?? null,
                        pointsAwarded: s?.pointsAwarded ?? null,
                        githubLink: s?.githubLink ?? null,
                        fileUrl: s?.fileUrl ?? null,
                        feedback: s?.feedback ?? null,
                    };
                });
                const done = progress.filter((p) => p.status === 'approved').length;
                const submitted = progress.filter((p) => p.status !== 'not_started' && p.status !== 'not_assigned').length;
                const assigned = progress.filter((p) => p.status !== 'not_assigned').length;
                const points = progress.reduce((sum, p) => sum + (Number(p.pointsAwarded) || 0), 0);
                return {
                    userId: uid,
                    enrollmentId: st.enrollmentId,
                    enrollmentStatus: st.status,
                    approvedAt: st.approvedAt,
                    timeline: timelineOf(st, st.duration),
                    name: st.name,
                    email: st.email,
                    college: st.college,
                    done,
                    assigned,
                    submitted,
                    points,
                    progress,
                };
            })
            .sort((a: any, b: any) => b.done - a.done || String(a.name).localeCompare(String(b.name))),
    };
}
