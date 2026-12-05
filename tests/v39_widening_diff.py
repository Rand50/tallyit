#!/usr/bin/env python3
"""Compares a privilege-matrix JSON (tests/v39_matrix_json.py output, or Release & QA's live capture) with the live
snapshot. Modes:
  equal   - must match live exactly (effective privileges, ACL entries, policies, default privileges, pg_net, bodies).
            Used for "before == live" and "rollback == live".
  nowiden - must not grant anything live does not already grant. Any False->True effective privilege, any new ACL entry
            for a role that had no access, any added policy role or default-privilege bit is a WIDENING and fails.
            A new explicit grant to a role that already had the same access through PUBLIC is listed separately
            ("explicit grant replacing the PUBLIC path"), because effective access is unchanged.
usage: v39_widening_diff.py <live.json> <other.json> <equal|nowiden> [--ignore-body fn1,fn2,...] [--expect-explicit N]
Exit 1 on any difference (equal) or any widening (nowiden)."""
import json, re, sys

live, other, mode = json.load(open(sys.argv[1])), json.load(open(sys.argv[2])), sys.argv[3]
ign = set()
expect_explicit = None
a = sys.argv[4:]
for i, x in enumerate(a):
    if x == '--ignore-body': ign = set(a[i + 1].split(';'))
    if x == '--expect-explicit': expect_explicit = int(a[i + 1])
bad, explicit, narrowed = [], [], []

def items(acl, owner='postgres'):
    if acl in (None, '', '(null=default)', '(default)'):
        return {('', 'X', owner), (owner, 'X', owner)}
    s = set()
    for it in acl.split(','):
        g, rest = it.split('=', 1); p, gr = rest.split('/')
        s.add((g, p.replace('*', ''), gr))
    return s

def per_grantee(s):
    d = {}
    for g, p, gr in s:
        d.setdefault(g, set()).update(p)
    return d

def cmp_sets(where, lv, ot, public_had=None):
    L, O = per_grantee(lv), per_grantee(ot)
    for g in set(L) | set(O):
        l, o = L.get(g, set()), O.get(g, set())
        if mode == 'equal':
            if l != o: bad.append(f'{where}: {g or "PUBLIC"} live={"".join(sorted(l))} now={"".join(sorted(o))}')
        else:
            extra = o - l
            if extra:
                if public_had is not None and g in ('anon', 'authenticated', 'service_role') and extra <= L.get('', set()) and public_had.get(g):
                    explicit.append(f'{where}: {g} {"".join(sorted(extra))} (had it through PUBLIC on live)')
                else:
                    bad.append(f'WIDENING {where}: {g or "PUBLIC"} gains {"".join(sorted(extra))}')
            if l - o: narrowed.append(f'{where}: {g or "PUBLIC"} loses {"".join(sorted(l - o))}')

# functions: effective booleans + bodies
LF = {r['fn']: r for r in live['functions']}; OF = {r['fn']: r for r in other['functions']}
if set(LF) != set(OF):
    bad.append(f'function set differs: only live {sorted(set(LF) - set(OF))} only now {sorted(set(OF) - set(LF))}')
for f in sorted(set(LF) & set(OF)):
    for k in ('anon', 'authenticated', 'service_role', 'public_grant'):
        l, o = LF[f][k], OF[f][k]
        if mode == 'equal' and l != o: bad.append(f'fn {f}: {k} live={l} now={o}')
        if mode == 'nowiden' and o and not l: bad.append(f'WIDENING fn {f}: {k} False -> True')
    if mode == 'equal' and LF[f]['body_md5'] != OF[f]['body_md5'] and f not in ign:
        bad.append(f'fn {f}: body md5 differs')
# function ACL entries
LX = {r['fn']: r for r in live['extra_readonly']['function_owner_secdef_acl']}
OX = {r['fn']: r for r in other['extra_readonly']['function_owner_secdef_acl']}
for f in sorted(set(LX) & set(OX)):
    for k in ('owner', 'secdef', 'returns', 'is_trigger_fn'):
        if LX[f][k] != OX[f][k]: bad.append(f'fn {f}: {k} live={LX[f][k]} now={OX[f][k]}')
    cmp_sets('fn ' + f, items(LX[f]['acl'], LX[f]['owner']), items(OX[f]['acl'], OX[f]['owner']),
             public_had={k: LF[f][k] for k in ('anon', 'authenticated', 'service_role')} if f in LF else None)
# tables
LT = {r['relname']: r for r in live['extra_readonly']['tables_anon_privs_rls']}
OT = {r['relname']: r for r in other['extra_readonly']['tables_anon_privs_rls']}
if set(LT) - set(OT): bad.append(f'tables missing now: {sorted(set(LT) - set(OT))}')
for t in sorted(set(OT) - set(LT)):
    (bad if mode == 'equal' else narrowed).append(f'table {t} exists only now (not on live; not compared)')
for t in sorted(set(LT) & set(OT)):
    for k in ('rls', 'force_rls', 'relkind'):
        if LT[t][k] != OT[t][k]: bad.append(f'table {t}: {k} live={LT[t][k]} now={OT[t][k]}')
    cmp_sets('table ' + t, items(LT[t]['acl']), items(OT[t]['acl']))
    for k in LT[t]:
        if k.startswith('anon_') and k not in ('anon_policies',) and isinstance(LT[t][k], bool):
            if mode == 'equal' and LT[t][k] != OT[t][k]: bad.append(f'table {t}: {k} live={LT[t][k]} now={OT[t][k]}')
            if mode == 'nowiden' and OT[t][k] and not LT[t][k]: bad.append(f'WIDENING table {t}: {k}')
    for k in ('anon_policies', 'public_role_policies'):
        if (mode == 'equal' and int(LT[t][k]) != int(OT[t][k])) or (mode == 'nowiden' and int(OT[t][k]) > int(LT[t][k])):
            bad.append(f'table {t}: {k} live={LT[t][k]} now={OT[t][k]}')
# policies naming anon/public
pk = lambda p: (p['tablename'], p['policyname'])
LP = {pk(p): p for p in live['extra_readonly']['policies_anon_or_public']}
OP = {pk(p): p for p in other['extra_readonly']['policies_anon_or_public']}
for k in set(LP) | set(OP):
    l, o = LP.get(k), OP.get(k)
    if mode == 'equal' and l != o: bad.append(f'policy {k}: live={l} now={o}')
    if mode == 'nowiden' and o and (not l or not set(o['roles'].strip('{}').split(',')) <= set(l['roles'].strip('{}').split(','))
                                   or (o['qual'], o['with_check'], o['cmd']) != (l['qual'], l['with_check'], l['cmd'])):
        bad.append(f'WIDENING policy {k}: {o}')
    if mode == 'nowiden' and l and not o: narrowed.append(f'policy {k[0]}.{k[1]} no longer applies to anon/public')
# community_variations rows and default privileges (schema public only; the local harness has no other Supabase schemas)
def cvd(j):
    d = {}
    for r in j['community_variations_and_default_acl']:
        if r['what'] == 'default_acl':
            m = re.match(r'(.*) in (\S+) for (\S+) type (\w)$', r['value'])
            if m.group(2) == 'public': d[('default_acl', m.group(3), m.group(4))] = m.group(1)
        else:
            d[(r['what'],)] = r['value']
    return d
LC, OC = cvd(live), cvd(other)
for k in sorted(set(LC) | set(OC)):
    l, o = LC.get(k, ''), OC.get(k, '')
    if k[0] == 'default_acl' or k[0] == 'table_acl':
        cmp_sets(' '.join(k), items(l) if l else set(), items(o) if o else set())
    elif k[0].startswith('policy '):
        lr, orl = (set(l.split(' | ')[0].split(',')) if l else set()), (set(o.split(' | ')[0].split(',')) if o else set())
        if mode == 'equal' and l != o: bad.append(f'{k[0]}: live={l} now={o}')
        if mode == 'nowiden' and (orl - lr or (l and o and l.split(' | ', 1)[1] != o.split(' | ', 1)[1])): bad.append(f'WIDENING {k[0]}: {o}')
        if mode == 'nowiden' and lr - orl: narrowed.append(f'{k[0]}: loses {",".join(sorted(lr - orl))}')
# pg_net functions and service_role table booleans
def x5(j, kind):
    return {r['obj']: (r['anon'], r['authenticated']) for r in j['extra_readonly']['net_schema_and_roles'] if r['kind'] == kind}
for kind in ('net_fn', 'svc_table'):
    L5, O5 = x5(live, kind), x5(other, kind)
    for k in sorted(set(L5) | set(O5)):
        if k not in L5 and kind == 'svc_table': continue
        l, o = L5.get(k, (False, False)), O5.get(k, (False, False))
        if mode == 'equal' and l != o: bad.append(f'{kind} {k}: live={l} now={o}')
        if mode == 'nowiden' and ((o[0] and not l[0]) or (o[1] and not l[1])): bad.append(f'WIDENING {kind} {k}: live={l} now={o}')

print(f'{mode}: {len(bad)} {"differences" if mode == "equal" else "widenings"}' + (f'; {len(explicit)} explicit grants replacing a PUBLIC path; {len(narrowed)} narrowings' if mode == 'nowiden' else ''))
for x in bad: print('  ' + x)
for x in explicit: print('  explicit (no new access): ' + x)
if expect_explicit is not None and len(explicit) != expect_explicit:
    print(f'  FAIL: expected {expect_explicit} explicit grants replacing a PUBLIC path, found {len(explicit)}'); sys.exit(1)
if '--show-narrowed' in a:
    for x in narrowed: print('  narrowed: ' + x)
sys.exit(1 if bad else 0)
