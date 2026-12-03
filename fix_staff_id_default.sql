-- Fix edura_staff id column default value
-- Run this in Supabase SQL Editor to add DEFAULT gen_random_uuid() to edura_staff.id
-- This fixes the "null value in column "id" of relation "edura_staff" violates not-null constraint" error

ALTER TABLE edura_staff
  ALTER COLUMN id SET DEFAULT gen_random_uuid();

-- Verify
SELECT column_name, column_default, is_nullable
FROM information_schema.columns
WHERE table_name = 'edura_staff' AND column_name = 'id';