#!/usr/bin/env python3
"""Runs the read-only matrix queries (tests/v39_privilege_matrix.sql + tests/v39_privilege_matrix_extra.sql) against a
database through psql and prints JSON in the same shape as Release & QA's live/privilege_matrix_pre.json, so the local
before/after states can be diffed against the live snapshot (tests/v39_widening_diff.py).
usage: v39_matrix_json.py "<psql command with connection args>" [label]  > out.json"""
import json, subprocess, sys, datetime, os

here = os.path.dirname(os.path.abspath(__file__))

def stmts(path):
    out, cur = [], []
    for line in open(path):
        if line.lstrip().startswith('--') and not cur:
            continue
        cur.append(line)
        if line.rstrip().endswith(';'):
            s = ''.join(cur).strip().rstrip(';')
            if s:
                out.append(s)
            cur = []
    return out

def run(psql, sql):
    q = "select coalesce(json_agg(t), '[]'::json) from (" + sql + ") t"
    r = subprocess.run(psql.split() + ['-X', '-tA', '-v', 'ON_ERROR_STOP=1', '-c', q], capture_output=True, text=True)
    if r.returncode:
        sys.exit(r.stderr)
    return json.loads(r.stdout)

psql = sys.argv[1]
m = stmts(os.path.join(here, 'v39_privilege_matrix.sql'))
x = stmts(os.path.join(here, 'v39_privilege_matrix_extra.sql'))
assert len(m) == 2 and len(x) == 5, (len(m), len(x))
keys = ['function_owner_secdef_acl', 'tables_anon_privs_rls', 'counts', 'policies_anon_or_public', 'net_schema_and_roles']
print(json.dumps({
    'captured_at': datetime.datetime.now().astimezone().isoformat(),
    'project': 'local harness (' + (sys.argv[2] if len(sys.argv) > 2 else 'db') + ')',
    'method': 'tests/v39_matrix_json.py via psql',
    'source': 'tests/v39_privilege_matrix.sql + tests/v39_privilege_matrix_extra.sql',
    'functions': run(psql, m[0]),
    'community_variations_and_default_acl': run(psql, m[1]),
    'extra_readonly': {k: run(psql, s) for k, s in zip(keys, x)},
}, indent=1))
