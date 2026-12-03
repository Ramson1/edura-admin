SELECT 
    id, 
    subject, 
    term, 
    created_at 
FROM edura_cbtQuestions 
WHERE term IS NOT NULL AND term != '';
