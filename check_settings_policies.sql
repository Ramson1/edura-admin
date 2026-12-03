-- Check if edura_settings has user_id column
SELECT column_name FROM information_schema.columns
WHERE table_name = 'edura_settings' AND table_schema = 'public';

-- Check RLS status and policies
SELECT relname, relsecurity FROM pg_class WHERE relname IN ('edura_settings', 'edura_class_specific_fees');

-- Check policies
SELECT tablename, policyname, cmd, roles, polenforcerowlevel
FROM pg_policies 
WHERE tablename IN ('edura_settings', 'edura_class_specific_fees')
ORDER BY tablename, policyname;
