-- SQL Migration: Add completion and essay tables for CBT exams
-- Run this in Supabase SQL Editor
-- Execute each section separately if you encounter errors

-- ============================================
-- SECTION 1: Create Completion Questions Table
-- ============================================
CREATE TABLE IF NOT EXISTS edura_cbtCompletion (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  subject TEXT NOT NULL,
  class TEXT NOT NULL,
  term TEXT DEFAULT '',
  duration INTEGER NOT NULL,
  purpose TEXT DEFAULT 'practice', -- 'practice', 'test', 'midterm', 'exam'
  questions JSONB NOT NULL, -- Array of completion questions
  image TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- SECTION 2: Create Essay Questions Table
-- ============================================
CREATE TABLE IF NOT EXISTS edura_cbtEssay (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  subject TEXT NOT NULL,
  class TEXT NOT NULL,
  term TEXT DEFAULT '',
  duration INTEGER NOT NULL,
  purpose TEXT DEFAULT 'practice',
  questions JSONB NOT NULL, -- Array of essay questions
  image TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- SECTION 3: Create Indexes for Performance
-- ============================================

-- Completion table indexes
DO $$ 
BEGIN
  -- Check and create indexes for edura_cbtCompletion
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_completion_subject') THEN
    CREATE INDEX idx_cbt_completion_subject ON edura_cbtCompletion(subject);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_completion_class') THEN
    CREATE INDEX idx_cbt_completion_class ON edura_cbtCompletion(class);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_completion_term') THEN
    CREATE INDEX idx_cbt_completion_term ON edura_cbtCompletion(term);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_completion_purpose') THEN
    CREATE INDEX idx_cbt_completion_purpose ON edura_cbtCompletion(purpose);
  END IF;
END $$;

-- Essay table indexes
DO $$ 
BEGIN
  -- Check and create indexes for edura_cbtEssay
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_essay_subject') THEN
    CREATE INDEX idx_cbt_essay_subject ON edura_cbtEssay(subject);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_essay_class') THEN
    CREATE INDEX idx_cbt_essay_class ON edura_cbtEssay(class);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_essay_term') THEN
    CREATE INDEX idx_cbt_essay_term ON edura_cbtEssay(term);
  END IF;
  
  IF NOT EXISTS (SELECT 1 FROM pg_indexes WHERE indexname = 'idx_cbt_essay_purpose') THEN
    CREATE INDEX idx_cbt_essay_purpose ON edura_cbtEssay(purpose);
  END IF;
END $$;

-- ============================================
-- SECTION 4: Verify Tables Were Created
-- ============================================
-- Run this separately if the above fails
SELECT 
  table_name, 
  column_name, 
  data_type,
  column_default
FROM information_schema.columns
WHERE table_name IN ('edura_cbtcompletion', 'edura_cbtessay')
ORDER BY table_name, ordinal_position;
