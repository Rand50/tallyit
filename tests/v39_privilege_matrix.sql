-- READ-ONLY privilege matrix for the v39 auth lockdown. Safe to run on live (SELECT only, no changes).
-- Release & QA: run it on live BEFORE the dry run and save the output (it is the exact "prior state" for
-- rollback), and run it again after apply: every row must show anon = f. Function names and booleans only.
-- Columns: signature | anon | authenticated | service_role | public (PUBLIC holds EXECUTE) | body md5
select p.oid::regprocedure::text as fn,
       has_function_privilege('anon', p.oid, 'execute') as anon,
       has_function_privilege('authenticated', p.oid, 'execute') as authenticated,
       has_function_privilege('service_role', p.oid, 'execute') as service_role,
       (p.proacl is null or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0)) as public_grant,
       md5(pg_get_functiondef(p.oid)) as body_md5
from pg_proc p
where p.pronamespace = 'public'::regnamespace
  and p.prokind in ('f', 'p')
  and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')
order by 1, 2;

-- community_variations: table ACL and the policy roles
select 'table_acl' as what, coalesce(array_to_string(c.relacl, ','), '(default)') as value
from pg_class c where c.oid = 'public.community_variations'::regclass
union all
select 'policy ' || policyname, array_to_string(roles, ',') || ' | ' || coalesce(qual, '')
from pg_policies where schemaname = 'public' and tablename = 'community_variations'
union all
select 'default_acl', coalesce(array_to_string(defaclacl, ','), '') || ' in ' || coalesce(defaclnamespace::regnamespace::text, 'all schemas') || ' for ' || defaclrole::regrole::text || ' type ' || defaclobjtype::text
from pg_default_acl
order by 1, 2;
