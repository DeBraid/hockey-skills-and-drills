-- Coach notes from the public request-a-drill / feedback form.
-- Safe to run more than once. Visible only on the private admin dashboard.
-- Optional email is the only personal detail stored. No IP addresses or user agents.

CREATE TABLE IF NOT EXISTS feedback (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  kind TEXT NOT NULL CHECK (kind IN ('drill', 'feedback', 'bug')),
  message TEXT NOT NULL CHECK (char_length(message) BETWEEN 1 AND 2000),
  email TEXT CHECK (email IS NULL OR (char_length(email) <= 254 AND email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$')),
  age_group TEXT CHECK (age_group IS NULL OR age_group IN ('U7', 'U9', 'U11', 'U13', 'U15', 'U18', 'Junior', 'Adult', 'Other')),
  user_id UUID REFERENCES users (id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS feedback_created_at ON feedback (created_at DESC);
