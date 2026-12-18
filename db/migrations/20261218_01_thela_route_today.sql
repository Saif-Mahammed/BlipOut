ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS thela_route jsonb NOT NULL DEFAULT '[]'::jsonb;
