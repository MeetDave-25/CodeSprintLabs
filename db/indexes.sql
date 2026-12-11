-- Performance indexes for the hottest lookups. Safe to run more than once.
-- CONCURRENTLY builds each index without locking the table against reads/writes.
-- Run each statement on its own (e.g. in the Neon SQL editor); CONCURRENTLY can't run inside a transaction.

CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_enrollment_requests_user      ON enrollment_requests ("userId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_enrollment_requests_internship ON enrollment_requests ("internshipId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_enrollment_requests_status    ON enrollment_requests (status);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_submissions_student_task      ON submissions ("studentId", "taskId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_submissions_task              ON submissions ("taskId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_submissions_status            ON submissions (status);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_tasks_internship_active       ON tasks ("internshipId", "isActive");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_notifications_user_read       ON notifications ("userId", "read");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_certificates_student          ON certificates ("studentId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_payments_student              ON payments ("studentId");
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_users_role_status             ON users (role, status);
