-- Check BOTH tables side by side
SELECT 'edura_classfees' as table_name, count(*) as row_count FROM edura_classfees
UNION ALL
SELECT 'edura_class_specific_fees', count(*) FROM edura_class_specific_fees;

-- Show data from both
SELECT 'edura_classfees_data' as section, row_to_json(t) FROM (SELECT * FROM edura_classfees) t;
SELECT 'edura_class_specific_fees_data' as section, row_to_json(t) FROM (SELECT * FROM edura_class_specific_fees) t;
