\set ON_ERROR_STOP on
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '10s';

SELECT current_database() AS base, current_user AS role_audit,
       ssl.ssl, ssl.version, ssl.cipher, current_setting('transaction_read_only') AS lecture_seule
FROM pg_stat_ssl ssl WHERE ssl.pid = pg_backend_pid();

SELECT table_name, ordinal_position, column_name, data_type, is_nullable, is_identity
FROM information_schema.columns
WHERE table_schema = 'public'
ORDER BY table_name, ordinal_position;

SELECT c.conrelid::regclass AS relation, c.conname, c.contype,
       pg_get_constraintdef(c.oid) AS definition
FROM pg_constraint c
JOIN pg_class t ON t.oid = c.conrelid
JOIN pg_namespace n ON n.oid = t.relnamespace
WHERE n.nspname = 'public'
ORDER BY c.conrelid::regclass::text, c.conname;

SELECT r.rolname, r.rolcanlogin, r.rolsuper, r.rolcreaterole, r.rolcreatedb,
       has_database_privilege(r.oid, current_database(), 'CONNECT') AS db_connect,
       has_schema_privilege(r.oid, 'public', 'USAGE') AS schema_usage,
       has_schema_privilege(r.oid, 'public', 'CREATE') AS schema_create
FROM pg_roles r WHERE r.rolname IN (current_user, 'university_life_app');

SELECT t.relname, t.relkind,
       has_table_privilege(r.oid, t.oid, 'SELECT') AS lecture,
       has_table_privilege(r.oid, t.oid, 'INSERT') AS insertion,
       has_table_privilege(r.oid, t.oid, 'UPDATE') AS modification,
       has_table_privilege(r.oid, t.oid, 'DELETE') AS suppression
FROM pg_class t
JOIN pg_namespace n ON n.oid = t.relnamespace AND n.nspname = 'public'
JOIN pg_roles r ON r.rolname = 'university_life_app'
WHERE t.relkind IN ('r', 'p', 'v')
ORDER BY t.relname;

SELECT t.relname, has_sequence_privilege(r.oid, t.oid, 'USAGE') AS usage,
       has_sequence_privilege(r.oid, t.oid, 'SELECT') AS lecture
FROM pg_class t
JOIN pg_namespace n ON n.oid = t.relnamespace AND n.nspname = 'public'
JOIN pg_roles r ON r.rolname = 'university_life_app'
WHERE t.relkind = 'S' ORDER BY t.relname;

SELECT to_regclass('public.utilisateur') IS NOT NULL AS comptes,
       to_regclass('public.semestre') IS NOT NULL AND to_regclass('public.filiere') IS NOT NULL
         AND to_regclass('public.module') IS NOT NULL AS referentiel
\gset
\if :comptes
  SELECT role, count(*) FROM public.utilisateur GROUP BY role ORDER BY role;
\endif
\if :referentiel
  SELECT f.nom AS filiere, s.nom AS semestre, count(*) AS modules
  FROM public.module m
  JOIN public.filiere f USING (id_filiere)
  JOIN public.semestre s USING (id_semestre)
  WHERE upper(f.nom) IN ('ADIA', 'IL', 'SISE')
    AND (s.nom ILIKE '%S5%' OR s.nom ILIKE '%5%')
  GROUP BY f.nom, s.nom ORDER BY f.nom, s.nom;
\endif

ROLLBACK;
