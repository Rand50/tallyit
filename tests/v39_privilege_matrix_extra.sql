-- READ-ONLY companion to tests/v39_privilege_matrix.sql (SELECT only; safe on live). These are the five extra catalog
-- queries Release & QA ran for live/privilege_matrix_pre.json (extra_readonly.*), in this order:
-- function_owner_secdef_acl, tables_anon_privs_rls, counts, policies_anon_or_public, net_schema_and_roles.
-- tests/v39_matrix_json.py runs both files and writes JSON in the same shape as privilege_matrix_pre.json.

select p.oid::regprocedure::text as fn, p.proowner::regrole::text as owner, p.prosecdef as secdef,
       coalesce(array_to_string(p.proacl, ','), '(null=default)') as acl,
       pg_get_function_result(p.oid) as returns,
       exists (select 1 from pg_trigger t where t.tgfoid = p.oid) as is_trigger_fn
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.prokind in ('f','p')
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
order by 1;

select c.relname, c.relkind, c.relrowsecurity as rls, c.relforcerowsecurity as force_rls,
       coalesce(array_to_string(c.relacl, ','), '(null=default)') as acl,
       has_table_privilege('anon', c.oid, 'SELECT') as anon_select,
       has_table_privilege('anon', c.oid, 'INSERT') as anon_insert,
       has_table_privilege('anon', c.oid, 'UPDATE') as anon_update,
       has_table_privilege('anon', c.oid, 'DELETE') as anon_delete,
       has_table_privilege('anon', c.oid, 'TRUNCATE') as anon_truncate,
       has_table_privilege('anon', c.oid, 'REFERENCES') as anon_references,
       has_table_privilege('anon', c.oid, 'TRIGGER') as anon_trigger,
       has_table_privilege('authenticated', c.oid, 'SELECT') as auth_select,
       (select count(*) from pg_policies po where po.schemaname='public' and po.tablename=c.relname and 'anon' = any(po.roles)) as anon_policies,
       (select count(*) from pg_policies po where po.schemaname='public' and po.tablename=c.relname and 'public' = any(po.roles)) as public_role_policies
from pg_class c where c.relnamespace='public'::regnamespace and c.relkind in ('r','v','m','p','S')
order by 1;

select (select count(*) from auth.users where is_anonymous) as anon_users,
       (select count(*) from auth.users) as total_users,
       (select count(*) from pg_policies where schemaname='public' and ('anon' = any(roles) or 'public' = any(roles))) as policies_anon_or_public,
       (select string_agg(n.nspname, ',') from pg_namespace n where n.nspname not like 'pg_%' and n.nspname <> 'information_schema' and has_schema_privilege('anon', n.oid, 'USAGE')) as anon_usage_schemas;

select tablename, policyname, roles::text, cmd, qual, with_check from pg_policies
where schemaname in ('public','storage') and ('anon' = any(roles) or 'public' = any(roles)) order by 1,2;

select 'net_fn' as kind, p.oid::regprocedure::text as obj, has_function_privilege('anon', p.oid, 'execute') as anon, has_function_privilege('authenticated', p.oid, 'execute') as authenticated
from pg_proc p where p.pronamespace = 'net'::regnamespace
union all
select 'svc_table', c.relname, has_table_privilege('service_role', c.oid, 'SELECT'), has_table_privilege('service_role', c.oid, 'DELETE')
from pg_class c where c.relnamespace='public'::regnamespace and c.relkind='r'
union all
select 'role', r.rolname || ' bypassrls=' || r.rolbypassrls::text, r.rolsuper, r.rolinherit from pg_roles r where r.rolname in ('anon','authenticated','service_role','authenticator')
order by 1,2;
