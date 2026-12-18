import sql from '@/lib/db';

let ensured = false;

/** Adds the applicant-profile columns to enrollment_requests on first use. Safe to call repeatedly. */
export async function ensureApplicantColumns() {
    if (ensured) return;
    await sql`
        ALTER TABLE enrollment_requests
            ADD COLUMN IF NOT EXISTS "applicantType" VARCHAR(20),
            ADD COLUMN IF NOT EXISTS "studentUniversity" VARCHAR(200),
            ADD COLUMN IF NOT EXISTS "studentYear" VARCHAR(30),
            ADD COLUMN IF NOT EXISTS "organizationName" VARCHAR(200),
            ADD COLUMN IF NOT EXISTS "industry" VARCHAR(60),
            ADD COLUMN IF NOT EXISTS "designation" VARCHAR(120),
            ADD COLUMN IF NOT EXISTS "experienceYears" VARCHAR(30),
            ADD COLUMN IF NOT EXISTS "skillsSummary" VARCHAR(500),
            ADD COLUMN IF NOT EXISTS "portfolioUrl" VARCHAR(300)
    `;
    ensured = true;
}
