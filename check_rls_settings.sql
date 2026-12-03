-- Check RLS on edura_settings
SELECT relname, relsecurity 
FROM pg_class 
WHERE relname = 'edura_settings';

-- Check policies on edura_settings
SELECT tablename, policyname, cmd, roles, polenforcerowlevel
FROM pg_policies 
WHERE tablename = 'edura_settings';

-- Check RLS on edura_class_specific_fees
SELECT relname, relsecurity 
FROM pg_class 
WHERE relname = 'edura_class_specific_fees';

-- Check policies on edura_class_specific_fees
SELECT tablename, policyname, cmd, roles, polenforcerowlevel
FROM pg_policies 
WHERE tablename = 'edura_class_specific_fees';
