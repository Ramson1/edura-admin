-- Check if UPDATE policy has proper WITH CHECK
SELECT 
  policyname,
  cmd,
  roles,
  qual,
  with_check
FROM pg_policies 
WHERE tablename = 'edura_class_specific_fees'
AND cmd = 'UPDATE';

-- Also check if RLS is enabled
SELECT relname, relrowsecurity 
FROM pg_class 
WHERE relname = 'edura_class_specific_fees';
