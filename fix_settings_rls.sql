-- Fix RLS on edura_settings
ALTER TABLE edura_settings ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "settings_anon_all" ON edura_settings;
DROP POLICY IF EXISTS "settings_authed_all" ON edura_settings;

-- Create permissive policies for all operations
CREATE POLICY "settings_anon_all" ON edura_settings FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "settings_authed_all" ON edura_settings FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Fix RLS on edura_class_specific_fees
ALTER TABLE edura_class_specific_fees ENABLE ROW LEVEL SECURITY;

-- Drop existing policies
DROP POLICY IF EXISTS "class_fees_anon_all" ON edura_class_specific_fees;
DROP POLICY IF EXISTS "class_fees_authed_all" ON edura_class_specific_fees;

-- Create permissive policies for all operations
CREATE POLICY "class_fees_anon_all" ON edura_class_specific_fees FOR ALL TO anon USING (true) WITH CHECK (true);
CREATE POLICY "class_fees_authed_all" ON edura_class_specific_fees FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- Verify policies
SELECT tablename, policyname, cmd, roles 
FROM pg_policies 
WHERE tablename IN ('edura_settings', 'edura_class_specific_fees')
ORDER BY tablename, policyname;
