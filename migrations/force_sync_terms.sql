-- Run this in Supabase SQL Editor to check what terms exist in edura_settings vs edura_cbtQuestions

SELECT 'edura_settings' AS source, term FROM edura_settings
UNION ALL
SELECT 'edura_cbtQuestions', term FROM edura_cbtQuestions;

-- If you want to force all questions to match the current settings term immediately, run this:
UPDATE edura_cbtQuestions
SET term = (SELECT term FROM edura_settings ORDER BY id DESC LIMIT 1);

UPDATE edura_cbt_completion
SET term = (SELECT term FROM edura_settings ORDER BY id DESC LIMIT 1);

UPDATE edura_cbt_essay
SET term = (SELECT term FROM edura_settings ORDER BY id DESC LIMIT 1);
