-- Check RLS status
SELECT relname, relsecurity 
FROM pg_class 
WHERE relname = 'edura_class_specific_fees';

-- Check policies
SELECT * FROM pg_policies 
WHERE tablename = 'edura_class_specific_fees';

-- Test update manually
UPDATE edura_class_specific_fees 
SET next_term_fees = 10000 
WHERE class_name = 'Creche'
RETURNING *;
