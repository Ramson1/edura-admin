-- Check edura_classfees structure
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_name = 'edura_classfees';

-- Check current data
SELECT * FROM edura_classfees;
