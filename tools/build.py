#!/usr/bin/env python3
"""content/*.txt -> topics/<id>.json + topics/index.json.  Format is described in content/README.md.  Run from the project root."""
import json, re, glob, os
SC = {os.path.basename(f)[:-5]: json.load(open(f)) for f in glob.glob('scenes/*.json')}
REF = json.load(open('tools/activities.json')); LEVELS = [(f'g{i}', f'grade-{i}', f'Grade {i}') for i in range(1, 13)] + [('y1', 'year-1', 'Year 1'), ('y2', 'year-2', 'Year 2'), ('y3', 'year-3', 'Year 3'), ('y4', 'year-4', 'Year 4+'), ('ap', 'ap', 'AP')]
band = lambda k: 'university' if k[0] == 'y' else 'high' if k == 'ap' else 'elementary' if int(k[1:]) < 6 else 'middle' if int(k[1:]) < 9 else 'high'
slug = lambda s: re.sub(r'[^a-z0-9]+', '-', s.lower().replace("'", '').replace('é', 'e').replace('ö', 'o').replace('ü', 'u').replace('ó', 'o').replace('í', 'i').replace('á', 'a').replace('â', 'a').replace('è', 'e').replace('ñ', 'n').replace('把', 'ba').replace('被', 'bei')).strip('-')
def bar(s): return [x.strip() for x in re.split(r'(?<=\s)\|(?=\s)', ' ' + s + ' ')]
def goal(s):
    out = []
    for c in s.split('&'):
        m = re.match(r'\s*([mp]):(\w+)\s+(<=|>=|==|!=|<|>|between)\s+(.+?)\s*$', c); assert m, c
        k, i, op, v = m.groups(); v = [float(x) for x in v.split()]; out.append({'measure' if k == 'm' else 'param': i, 'op': op, 'value': v if op == 'between' else v[0]})
    return out[0] if len(out) == 1 else {'all': out}
def question(l):
    num = l[1] == 'n'; body, why = l[2 if num else 1:].split(' :: ', 1); f = bar(body)
    if num: assert len(f) == 4, l; return dict(q=f[0], number=float(f[1]), unit=f[2], tolerance=float(f[3]), why=why.strip())
    assert len(f) == 5 and len(set(f[1:])) == 4, (l, f); return dict(q=f[0], options=f[1:], why=why.strip())
hints = lambda s: [h.strip() for h in s.split(' ; ')]
topics = []
for f in sorted(glob.glob('content/[0-9]-*.txt')):
    for raw in open(f, encoding='utf-8'):
        l = raw.rstrip('\n')
        if not l.strip(): continue
        c, r = l[0], l[1:].strip()
        if l.startswith('@std'): T['standards'] = [x.strip() for x in l[4:].split(', ')]
        elif c == '@':
            i, sub, g, sc, title, summ = bar(r); T = dict(schemaVersion='2.0', id=i, title=title, subject=sub, grade=band(g), level=dict((a, b) for a, b, _ in LEVELS)[g], scene=sc, summary=summ, standards=[], chapters=[]); topics.append(T)
        elif l.startswith('##'):
            p = bar(l[2:]); C = dict(id=re.sub(r'[^a-z0-9]+', '-', p[0].lower()).strip('-'), title=p[0], goal='', activity={}, notes=[], example=None, words=[], practice=[], test=[]); T['chapters'].append(C)
            if len(p) == 1: pass
            elif p[1].startswith('='): a = REF[p[1][1:]]; C['from'] = p[1][1:]; C['activity'] = {'text': '', **json.loads(json.dumps(a))}
            else: C['activity'] = {'text': '', 'camera': p[1], 'set': json.loads(p[2])}
        elif c == '^': C['goal'] = r
        elif c == '.': C['activity']['text'] = r
        elif c == '-': C['notes'].append(r)
        elif c == '>': q, a = r.split(' => ', 1); C['example'] = dict(q=q, a=a)
        elif c == '~': w, d = r.split(' = ', 1); C['words'].append([w, d])
        elif c == '?': C['practice'].append(question(l))
        elif c == '!': C['test'].append(question(l))
        elif l.startswith('%pick'):
            p = bar(l[5:]); C['activity']['challenge'] = dict(type='pick', prompt=p[0], accept=p[1].split(','), wrong=dict(x.split('=', 1) for x in p[4].split(' ; ')) if len(p) > 4 else {}, hints=hints(p[2]), success=p[3])
        elif l.startswith('%reach'):
            p = bar(l[6:]); C['activity']['challenge'] = dict(type='reach', prompt=p[0], goal=goal(p[1]), watch=p[2], hold=.6, hints=hints(p[3]), success=p[4])
        else: raise SystemExit(f'{f}: cannot read: {l}')
# content/full/*.txt: topics that take their title, chapters and scene from the map. "@g1 Title | summary", then one "#" per chapter.
full = {}; bad = []
for f in sorted(glob.glob('content/full/*.txt')):
    for n, raw in enumerate(open(f, encoding='utf-8'), 1):
        l = raw.rstrip('\n'); at = f'{f}:{n}: {l[:90]}'
        if not l.strip(): continue
        c, r = l[0], l[1:].strip()
        try:
            if c == '@': k, rest = r.split(' ', 1); course, _, rest = rest.rpartition(' > '); title, summ = rest.split(' | '); key = (k, course, title); assert key not in full, 'twice'; F = full[key] = dict(summary=summ, chapters=[], at=at)
            elif c == '#': C = dict(goal='', activity={}, notes=[], example=None, words=[], practice=[], test=[]); F['chapters'].append(C)
            elif c == '^': C['goal'] = r
            elif c == '.': t, _, st = r.partition(' | '); C['activity'] = {'text': t, 'set': json.loads(st or '{}')}
            elif c == '-': C['notes'].append(r)
            elif c == '>': q, a = r.split(' => ', 1); C['example'] = dict(q=q, a=a)
            elif c == '~': w, d = r.split(' = ', 1); C['words'].append([w, d])
            elif c == '?': C['practice'].append(question(l))
            elif c == '!': C['test'].append(question(l))
            else: raise ValueError('cannot read')
        except Exception as e: bad.append(f'{at}\n   {type(e).__name__}: {e}')
packs = {}
# The curriculum map: every topic of every level. "=id" is a topic written in content/*.txt; the rest are written when opened.
ready = {t['id']: t for t in topics}; used = set(); ids = set(); levels = []; count = 0
for line in ''.join(open(f, encoding='utf-8').read() for f in ('content/map/grades-1-6.txt', 'content/map/grades-7-9.txt', 'content/map/grades-10-12.txt', 'content/map/university.txt', 'content/map/ap.txt')).splitlines():
    if line.startswith('## '): S = dict(name=line[3:], topics=[]); L['subjects'].append(S); continue
    if line.startswith('# '): k = line[2:]; _, i, n = next(x for x in LEVELS if x[0] == k); L = dict(id=i, name=n, band=band(k), subjects=[]); levels.append(L); continue
    if not line.strip(): continue
    if line[0] == '=':
        t = ready[line[1:].strip()]; assert t['level'] == L['id'], t['id']; t['subject'] = S['name']; used.add(t['id'])
        e = dict(id=t['id'], title=t['title'], parts=[c['title'] for c in t['chapters']], chapters=[c['id'] for c in t['chapters']], summary=t['summary'], ready=True)
        if t['scene'] != 'page': e['scene'] = t['scene']
    else:
        body, _, sc = line.partition(' | '); title, parts = body.rsplit(': ', 1); parts = [p.strip() for p in parts.split(';')]; parts = [p[0].upper() + p[1:] for p in parts]
        F = full.pop((k, S['name'] if k == 'ap' else '', title), None)
        assert 3 <= len(parts) <= 7 and len({slug(p) for p in parts}) == len(parts), line; e = dict(id=f"{slug(S['name']) if k == 'ap' else k}-{slug(title)}", title=title, parts=parts, chapters=[slug(p) for p in parts])
        if sc: assert sc in SC, line; e['scene'] = sc
        if F:
            if len(F['chapters']) != len(parts): bad.append(f"{F['at']}\n   {len(F['chapters'])} chapters, map has {len(parts)}"); continue
            pk = slug(S['name']) if k == 'ap' else f"{k}-{slug(S['name'])}"; chs = []
            for p, C in zip(parts, F['chapters']):
                need = [n for n, ok in dict(goal=C['goal'], notes=len(C['notes']) >= 3, example=C['example'], words=C['words'], practice=len(C['practice']) >= 2, test=len(C['test']) >= 3).items() if not ok]
                if need: bad.append(f"{F['at'][:70]} [{p}] needs {', '.join(need)}")
                if C['activity']: C['activity'] = {**C['activity'], 'camera': next(iter(SC[sc]['cameras']))}
                chs.append(dict(id=slug(p), title=p, **C))
            t = dict(schemaVersion='2.0', id=e['id'], title=title, subject=S['name'], grade=L['band'], level=L['id'], scene=sc or 'page', summary=F['summary'], standards=[], chapters=chs)
            packs.setdefault(pk, {})[t['id']] = t; e.update(ready=True, summary=F['summary'], pack=pk)
    assert e['id'] not in ids, e['id']; ids.add(e['id']); S['topics'].append(e); count += 1
# Courses: content/map/courses.txt puts every topic in one course (Algebra 1, Biology), and every course in a field (Math, Science).
short = {x[0]: x[1] for x in LEVELS}; place = {}; whole = {}; courses = []; field = None
for line in open('content/map/courses.txt', encoding='utf-8').read().splitlines():
    if line.startswith('## '): courses.append(dict(id=f'course-{slug(line[3:])}', name=line[3:], field=field)); continue
    if line.startswith('# '): field = line[2:]; continue
    if not line.strip(): continue
    lv, _, names = line.partition(' ')
    for n in names.split('; '):
        d, key = (whole, (short[lv], n[:-2])) if n.endswith('/*') else (place, (short[lv], n))
        if key in d: bad.append(f'courses.txt lists {key} twice')
        d[key] = courses[-1]['name']
hit = set()
for L in levels:
    for S in L['subjects']:
        for e in S['topics']:
            a, b = (L['id'], S['name']), (L['id'], e['title']); found = [(m, x) for m, x in ((whole, a), (place, b)) if x in m]
            if len(found) != 1: bad.append(f"{b} is in {len(found)} courses in courses.txt, needs 1"); continue
            e['course'] = found[0][0][found[0][1]]; hit.add((id(found[0][0]), found[0][1]))
bad += [f'courses.txt: no such topic {x}' for m in (place, whole) for x in m if (id(m), x) not in hit]
# Binders: content/map/order.txt puts every topic of a level in teaching order. AP courses are binders already, in unit order.
byname = {x[0]: L for x in LEVELS for L in levels if L['id'] == x[1]}; left = {}; B = None
for k, L in byname.items():
    L['binders'] = [dict(id=slug(S['name'].removeprefix('AP ')), name=S['name'], parts=[dict(topics=[e['id'] for e in S['topics']])]) for S in L['subjects']] if k == 'ap' else []
    if k != 'ap': left[k] = {e['title']: e['id'] for S in L['subjects'] for e in S['topics']}
for line in open('content/map/order.txt', encoding='utf-8').read().splitlines():
    if line.startswith('### '): B['parts'].append(dict(name=line[4:], topics=[])); continue
    if line.startswith('## '): n, _, pick = line[3:].partition(' | '); B = dict(id=slug(n), name=n, parts=[]); byname[k]['binders'].append(B); B.update(choose=True) if pick else None; continue
    if line.startswith('# '): k = line[2:]; continue
    if not line.strip(): continue
    ts = [left[k].pop(n, None) or bad.append(f'order.txt: {k} {n} is not on the map, or is listed twice') for n in line.split('; ')]
    if B['parts']: B['parts'][-1]['topics'] = ts; continue
    cut, name = (4, 'Quarter') if k[0] == 'g' and len(ts) > 5 else (2, 'Semester') if k[0] == 'y' and len(ts) > 3 else (1, '')
    for i in range(cut): B['parts'].append(dict(**({'name': f'{name} {i + 1}'} if name else {}), topics=ts[-(-i * len(ts) // cut):-(-(i + 1) * len(ts) // cut)]))
bad += [f'order.txt: {k} {n} is missing' for k, d in left.items() for n in d]
if full: bad += [f'not on the map: {x}' for x in full]
if bad: raise SystemExit('\n'.join(bad))
assert used == set(ready), set(ready) - used
assert not full, ('not on the map', list(full))
for f in glob.glob('topics/*.json'): os.remove(f)
os.makedirs('topics', exist_ok=True)
for t in topics: json.dump({'$schema': '../schema/topic.schema.json', **t}, open(f"topics/{t['id']}.json", 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for f in glob.glob('topics/pack/*.json'): os.remove(f)
os.makedirs('topics/pack', exist_ok=True)
for k, v in packs.items(): json.dump(v, open(f'topics/pack/{k}.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
topics += [t for v in packs.values() for t in v.values()]
json.dump(dict(scenes={i: {k: s['look'][k] for k in ('backdrop', 'tone', 'accent')} for i, s in SC.items()}, courses=courses, levels=levels), open('topics/index.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(count, 'topics on the map,', len(topics), 'written in full,', sum(len(t['chapters']) for t in topics), 'chapters,', sum(len(c['practice']) + len(c['test']) for t in topics for c in t['chapters']), 'questions')
