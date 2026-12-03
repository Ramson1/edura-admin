-- Test RLS by running as anon
SET ROLE anon;

-- Try to select
SELECT * FROM edura_settings LIMIT 1;

-- Try to insert
INSERT INTO edura_settings (session, term, user_id) VALUES ('test', 'test', '00000000-0000-0000-0000-000000000000');
