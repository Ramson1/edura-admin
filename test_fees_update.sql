-- Test UPDATE with anon role (what the client uses)
SET ROLE anon;
UPDATE edura_class_specific_fees 
SET next_term_fees = 20000 
WHERE class_name = 'Creche'
RETURNING *;

-- Reset role
RESET ROLE;
