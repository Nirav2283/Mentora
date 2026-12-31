-- Migration: 20261230190000_security_rate_limit_and_indexes
-- Purpose: Add distributed rate-limit table and composite performance indexes (100% add-only, non-destructive).
-- Safe to run multiple times (IF NOT EXISTS).

CREATE TABLE IF NOT EXISTS "RateLimitBuckets" (
  "Key"       TEXT         PRIMARY KEY,
  "Count"     INTEGER      NOT NULL DEFAULT 1,
  "ResetAt"   TIMESTAMP(3) NOT NULL,
  "UpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS "RateLimitBuckets_ResetAt_idx"
  ON "RateLimitBuckets" ("ResetAt");

-- Composite performance indexes for 1,000 concurrent users (eliminates full table scans)
CREATE INDEX IF NOT EXISTS "Users_CollegeID_RoleID_AccountStatusID_idx"
  ON "Users" ("CollegeID", "RoleID", "AccountStatusID");

CREATE INDEX IF NOT EXISTS "Students_CollegeID_ActivityStatusID_idx"
  ON "Students" ("CollegeID", "ActivityStatusID");

CREATE INDEX IF NOT EXISTS "Students_CollegeID_CurrentSem_idx"
  ON "Students" ("CollegeID", "CurrentSem");

CREATE INDEX IF NOT EXISTS "StudentMentors_CollegeID_MentorID_ToDate_idx"
  ON "StudentMentors" ("CollegeID", "MentorID", "ToDate");

CREATE INDEX IF NOT EXISTS "StudentMentors_CollegeID_StudentID_ToDate_idx"
  ON "StudentMentors" ("CollegeID", "StudentID", "ToDate");

CREATE INDEX IF NOT EXISTS "MentoringSessions_StudentMentorID_DateOfMentoring_idx"
  ON "MentoringSessions" ("StudentMentorID", "DateOfMentoring" DESC);

CREATE INDEX IF NOT EXISTS "MentoringSessions_NextMentoringDate_idx"
  ON "MentoringSessions" ("NextMentoringDate");

CREATE INDEX IF NOT EXISTS "MentoringSessions_ScheduledMeetingDate_idx"
  ON "MentoringSessions" ("ScheduledMeetingDate");

CREATE INDEX IF NOT EXISTS "UserSessions_UserID_RevokedAt_ExpiresAt_idx"
  ON "UserSessions" ("UserID", "RevokedAt", "ExpiresAt");

CREATE INDEX IF NOT EXISTS "UserSessions_ExpiresAt_idx"
  ON "UserSessions" ("ExpiresAt");

CREATE INDEX IF NOT EXISTS "LoginOtps_UserID_ConsumedAt_CreatedAt_idx"
  ON "LoginOtps" ("UserID", "ConsumedAt", "CreatedAt" DESC);

CREATE INDEX IF NOT EXISTS "PasswordResetTokens_UserID_ConsumedAt_idx"
  ON "PasswordResetTokens" ("UserID", "ConsumedAt");

CREATE INDEX IF NOT EXISTS "BillingOrders_CollegeID_Status_CreatedAt_idx"
  ON "BillingOrders" ("CollegeID", "Status", "CreatedAt" DESC);

CREATE INDEX IF NOT EXISTS "SubscriptionAuditLogs_Action_CreatedAt_idx"
  ON "SubscriptionAuditLogs" ("Action", "CreatedAt" DESC);
