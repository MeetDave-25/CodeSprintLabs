-- Schema for: applicant details, internship projects, per-student timelines,
-- stored resume/image files, and the public portfolio ("Our Work").
-- Everything is additive and safe to run more than once. The app also creates
-- these on first use, so running this file is optional (it just does it up front).
-- Run in the Neon SQL editor, or: psql "$DATABASE_URL" -f db/schema-projects.sql

-- 1. Applicant details on enrollment requests (student / professional / freelancer)
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "applicantType"     TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "studentUniversity" TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "studentYear"       TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "organizationName"  TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "industry"          TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "designation"       TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "experienceYears"   TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "skillsSummary"     TEXT;
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "portfolioUrl"      TEXT;

-- 2. Per-student timeline: originally scheduled end, kept when "endDate" becomes the actual completion date
ALTER TABLE enrollment_requests ADD COLUMN IF NOT EXISTS "plannedEndDate" TIMESTAMP;

-- 3. Projects inside an internship, and the enrolled students on each
CREATE TABLE IF NOT EXISTS internship_projects (
    id SERIAL PRIMARY KEY,
    "internshipId" TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'planning',   -- planning | active | review | completed
    "techStack" TEXT,
    "repoUrl" TEXT,
    "dueDate" TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS internship_projects_internship_idx ON internship_projects ("internshipId");

CREATE TABLE IF NOT EXISTS internship_project_members (
    id SERIAL PRIMARY KEY,
    "projectId" INTEGER NOT NULL REFERENCES internship_projects(id) ON DELETE CASCADE,
    "userId" TEXT NOT NULL,
    role TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE ("projectId", "userId")
);

-- 4. Uploaded files kept in Postgres (resumes: private; portfolio images: public)
CREATE TABLE IF NOT EXISTS stored_files (
    id TEXT PRIMARY KEY,                       -- uuid
    "userId" TEXT NOT NULL,
    kind TEXT NOT NULL,                        -- resume | portfolio-image
    "originalName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    size INTEGER NOT NULL,
    data TEXT NOT NULL,                        -- base64
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS stored_files_user_idx ON stored_files ("userId");

-- 5. Public portfolio ("Our Work" page)
CREATE TABLE IF NOT EXISTS portfolio_projects (
    id SERIAL PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    category TEXT,
    client TEXT,
    summary TEXT,
    description TEXT,
    "techStack" TEXT,
    "coverImage" TEXT,
    "liveUrl" TEXT,
    "repoUrl" TEXT,
    year INTEGER,
    highlights JSONB DEFAULT '[]'::jsonb,
    "isPublished" BOOLEAN DEFAULT false,
    "isFeatured" BOOLEAN DEFAULT false,
    "order" INTEGER DEFAULT 0,
    "sourceProjectId" INTEGER,                 -- internship_projects.id it was published from, if any
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Phone / browser push notifications (one row per device that turned notifications on)
CREATE TABLE IF NOT EXISTS push_subscriptions (
    id SERIAL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    endpoint TEXT NOT NULL UNIQUE,
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    "userAgent" TEXT,
    created_at TIMESTAMP NOT NULL DEFAULT NOW(),
    "lastUsedAt" TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions ("userId");
