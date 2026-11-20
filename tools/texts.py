"""All the game's texts in one spreadsheet, and back.

  python tools/texts.py export            -> docs/texts.xlsx (every text the player can read, one per row)
  python tools/texts.py import [file]     -> the "New text" column written back into the sources

The export reads the sources themselves (the C files, the generated item tables, the places' names, the subtitles),
so it is always the game as it is. Each row knows its file and which string of that file it is; the import finds it
again (by that place, else by its old text), puts the new text in, and remembers the item tables' changes in
tools/text_overrides.json (tools/build_items.mjs writes those tables again from the web engine's data: it applies
them after). Then: node tools/cutscene/subs.mjs (subtitles) and ./build.sh.
"""
import json, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from xlsx_mini import write_xlsx, read_xlsx

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
XLSX = os.path.join(ROOT, 'docs', 'texts.xlsx')
OVERRIDES = os.path.join(ROOT, 'tools', 'text_overrides.json')

C_FILES = ['src/main.c', 'src/skills.c', 'src/items.c', 'src/menu.c', 'src/pause.c', 'src/title.c', 'src/settings.c',
           'src/items_data.h']
PLACE_SRC = 'tools/build_acts.mjs'
PLACE_COPIES = ['src/act1.h', 'src/act2.h', 'src/sides.h', 'src/act3.h', 'src/act4.h', 'src/act5.h', 'src/act6.h', 'src/act7.h']
SRT = ['intro', 'act2', 'act3', 'act4', 'act5', 'act6', 'act7', 'ending']

QUEST_FIELDS = ['title', 'giver', 'foe', 'offer, line 1', 'offer, line 2', 'reminder, line 1', 'reminder, line 2',
                'foe slain (banner)', 'foe slain (where to go)', 'thanks', 'reward choice A', 'reward choice B',
                'afterwards, line 1', 'afterwards, line 2', 'quest page (open)', 'quest page (done)']
SKIP_LINE = re.compile(r'assertf|debugf|#include|fopen|sprite_load|spr_load|t3d_model_load|wav64_open|music_play|'
                       r'cutscene_play|cinema_play|snprintf\(fn|snprintf\(f,|rom:/|LOOK\(|_anim|_cell|#define CS_')
ID_LIKE = re.compile(r'^[a-z0-9_]+$')


def literals(line):
    """the string literals of a C/JS line (outside // comments): (start, end, text), end exclusive, quotes included"""
    out, i, n = [], 0, len(line)
    while i < n:
        c = line[i]
        if c == '/' and i + 1 < n and line[i + 1] == '/':
            break
        if c in '"\'':
            q, j = c, i + 1
            while j < n and line[j] != q:
                j += 2 if line[j] == '\\' else 1
            if j < n:
                out.append((i, j + 1, line[i + 1:j], q))
            i = j + 1
            continue
        i += 1
    return out


def readable(t):
    core = re.sub(r'%[-+ 0-9.]*[dsfcxu%]', '', t)       # (what is left without the placeholders)
    if len(re.findall(r'[A-Za-z]', core)) < 2:
        return False
    if re.match(r'^[A-Za-z0-9_%]+$', t) and ('_' in t or '%' in t):   # (animation names, file patterns)
        return False
    if ID_LIKE.match(t) or t.startswith('%') and len(t) < 4:
        return False
    if re.search(r'\.(sprite|t3dm|wav64|m1v|grid|font64|sf64|mid64)', t):
        return False
    return True


def note_for(cat, t):
    n = []
    ph = re.findall(r'%[-+ 0-9.]*[dsfcxu%]', t)
    if ph:
        n.append('keep ' + ' '.join(dict.fromkeys(ph)) + ' (numbers and words the game puts in)')
    if '\\' in t:
        n.append('keep the \\ escapes')
    if cat in ('NPC talk', 'Quests', 'Messages', 'Traveler'):
        n.append('about 46 characters at most')
    if cat == 'Subtitles':
        n.append('about 44 characters at most')
    if cat in ('Equipment', 'Place names', 'Skills') and len(t) < 28:
        n.append('short: it shares the line')
    return '; '.join(n)


def scan_c(rel):
    """rows of a C file: (id, category, where, text) with their positions"""
    lines = open(os.path.join(ROOT, rel), encoding='utf-8').read().split('\n')
    rows, k = [], 0
    region, entry_i, entry_name, in_block = None, 0, '', False
    for ln, line in enumerate(lines):
        st = line.strip()
        if '/*' in st and '*/' not in st:
            in_block = True
        if in_block:
            if '*/' in st:
                in_block = False
            continue
        # which table this line is in (main.c, items_data.h)
        m = re.search(r'static const (?:QuestDef quests|NpcDef npcDefs|MercClass mercClasses|char \*const (\w+))', line)
        if m:
            region = m.group(1) or re.search(r'(quests|npcDefs|mercClasses)', line).group(1)
            entry_i = 0
        m2 = re.search(r'static const (\w+) (\w+)\[', line)
        if rel.endswith('items_data.h') and m2:
            region = m2.group(2)
        if rel.endswith('skills.c') and 'static const' in line:
            region = 'skills'
        lits = [x for x in literals(line)]
        if region == 'quests' and st.startswith('{ "'):
            entry_i, entry_name = 0, lits[0][2] if lits else ''
        if region == 'npcDefs' and st.startswith('{ AREA_'):
            entry_i, entry_name = 0, lits[0][2] if lits else ''
        for (a, b, t, q) in lits:
            k += 1
            if SKIP_LINE.search(line) or not readable(t):
                if region in ('quests', 'npcDefs'):
                    entry_i += 1
                continue
            cat, where = 'Other messages', f'{rel}:{ln + 1}'
            if region == 'quests':
                cat, where = 'Quests', f'{entry_name}: {QUEST_FIELDS[entry_i] if entry_i < len(QUEST_FIELDS) else "?"}'
                entry_i += 1
            elif region == 'npcDefs':
                cat = 'NPC talk'
                where = f'{entry_name}: name' if entry_i == 0 else f'{entry_name}: talk {(entry_i + 1) // 2}, line {2 - entry_i % 2}'
                entry_i += 1
            elif rel.endswith('items_data.h'):
                cat, where = 'Equipment', {'tier_names': 'material (tier) name', 'families': 'weapon kind', 'item_bases': 'base item name',
                                           'affixes': 'magic property name (prefix / suffix, by tier)', 'uniques': 'unique item',
                                           'rare_words_weapon': 'rare name word (weapons)', 'rare_words_armor': 'rare name word (armor)',
                                           'rare_words_jewelry': 'rare name word (jewelry)', 'poor_words': 'poor item word'}.get(region, region or 'table')
            elif rel.endswith('skills.c'):
                cat, where = 'Skills', 'skill name' if a < 30 else 'skill description'
            elif region in ('mercClasses', 'mercNames', 'captainNames', 'merchantNames'):
                cat, where = 'Hirelings and traders', region
            elif region == 'credits':
                cat, where = 'Credits', 'credits line (* at the start: a heading)'
            elif region and region.startswith('db'):
                cat, where = 'Debug page', region
            elif region == 'done':
                cat, where = 'Messages', 'act complete banner'
            elif 'say(' in line and 'pause_say' not in line:
                cat = 'Traveler' if 'trav_go' in line or 'Traveler' in line else 'Messages'
            elif 'float_add' in line:
                cat = 'Messages'; where += ' (floating text)'
            elif rel in ('src/pause.c', 'src/title.c', 'src/settings.c', 'src/menu.c') or 'text(' in line or 'text_c(' in line or 'pause_say' in line:
                cat = 'Menus and screens'
            elif rel == 'src/items.c':
                cat = 'Items and properties'
            if rel == 'src/items.c' or (rel == 'src/menu.c' and ('mod_text' in line or '%' in t)):
                cat = 'Items and properties' if cat == 'Other messages' else cat
            if region is not None and st.startswith('};'):
                pass
            rows.append({'id': f'{rel}#{k}', 'cat': cat, 'where': where, 'text': t})
        if st.startswith('};') or st.startswith('} '):
            if region and not rel.endswith('items_data.h'):
                region = None
    return rows


def scan_places():
    lines = open(os.path.join(ROOT, PLACE_SRC), encoding='utf-8').read().split('\n')
    rows, k = [], 0
    for ln, line in enumerate(lines):
        for (a, b, t, q) in literals(line):
            k += 1
            if re.search(r"name: ['`]$", line[:a + 1].replace(' ', ' ')) or line[max(0, a - 6):a] == 'name: ':
                if readable(t):
                    rows.append({'id': f'{PLACE_SRC}#{k}', 'cat': 'Place names', 'where': f'{PLACE_SRC}:{ln + 1}', 'text': t})
    return rows


def scan_srt():
    rows = []
    for name in SRT:
        rel = f'tools/cutscene/{name}.srt'
        p = os.path.join(ROOT, rel)
        if not os.path.exists(p):
            continue
        lines = open(p, encoding='utf-8').read().split('\n')
        for ln, line in enumerate(lines):
            s = line.strip()
            if not s or s.isdigit() or '-->' in s:
                continue
            rows.append({'id': f'{rel}#L{ln + 1}', 'cat': 'Subtitles', 'where': f'{name} cutscene', 'text': line.rstrip('\r')})
    return rows


def all_rows():
    rows = []
    for f in C_FILES:
        rows += scan_c(f)
    rows += scan_places() + scan_srt()
    order = ['Quests', 'NPC talk', 'Traveler', 'Messages', 'Hirelings and traders', 'Skills', 'Equipment', 'Items and properties',
             'Place names', 'Subtitles', 'Menus and screens', 'Credits', 'Debug page', 'Other messages']
    rows.sort(key=lambda r: order.index(r['cat']) if r['cat'] in order else 99)
    for r in rows:
        r['note'] = note_for(r['cat'], r['text'])
    return rows


def export():
    rows = all_rows()
    F, B = 'plain', 'bold'
    guide = [
        ('ANAROCH 64: every text of the game', B),
        ('', F),
        ('Sheet "Texts": one text per row. Write your version in the yellow column "New text" (E).', F),
        ('Leave "New text" empty to keep a text as it is. Do not change columns A to D: the import uses them to find each text.', F),
        ('Keep placeholders such as %d, %s, %.1f and %% where they are (the game puts numbers and words there), and keep \\ escapes.', F),
        ('Line limits: about 46 characters for NPC talk, quest lines and messages; about 44 for subtitles. Each line of a pair is its own row.', F),
        ('Column F (Notes) says what to keep or how long it may be. Filter by column B (Category) to work on one kind of text at a time.', F),
        ('Send the file back as it is; the changes are applied with: python tools/texts.py import', F),
        ('', F),
        ('Example row (how a change looks):', B),
    ]
    ex = ['src/main.c#123', 'NPC talk', 'ODA THE FARMER: talk 1, line 1', 'Gideon trades, Brother Ansel reads runes,', 'Gideon sells, Brother Ansel reads runes,', 'about 46 characters at most']
    hdr = ['ID', 'Category', 'Where / what', 'Original text', 'New text', 'Notes']
    g_rows = [[t] for t, f in guide] + [hdr, ex]
    g_st = [1 if f is B else 0 for t, f in guide] + [1, [0, 0, 0, 2, 3, 0]]
    data = [hdr] + [[r['id'], r['cat'], r['where'], r['text'], None, r['note']] for r in rows]
    d_st = [1] + [[0, 0, 0, 2, 3, 0]] * len(rows)
    os.makedirs(os.path.dirname(XLSX), exist_ok=True)
    write_xlsx(XLSX, [('How to use', g_rows, g_st, [120, 16, 30, 44, 44, 30], None, None),
                      ('Texts', data, d_st, [16, 18, 34, 50, 50, 34], (4, 1, 'E2'), f'A1:F{len(rows) + 1}')])
    cats = {}
    for r in rows:
        cats[r['cat']] = cats.get(r['cat'], 0) + 1
    print(f'wrote {XLSX}: {len(rows)} texts')
    for c, n in cats.items():
        print(f'  {c}: {n}')


def find_literal(lines, kth):
    """the k-th string literal of a file (as scan_c / scan_places count them): (line index, start, end)"""
    k, in_block = 0, False
    for ln, line in enumerate(lines):
        st = line.strip()
        if '/*' in st and '*/' not in st:
            in_block = True
        if in_block:
            if '*/' in st:
                in_block = False
            continue
        for (a, b, t, q) in literals(line):
            k += 1
            if k == kth:
                return ln, a, b
    return None


TXT = os.path.join(ROOT, 'docs', 'texts.txt')
TXT_HEAD = """ANAROCH 64 - EVERY TEXT OF THE GAME
====================================

How to use this file (it opens in Notepad):
- Each text has three lines: where it is (#...), what it says now (OLD:), and an empty NEW: line.
- To change a text, write your version after "NEW: " on its line. Leave NEW: empty to keep the text as it is.
- Do not change the # lines or the OLD: lines: they tell the import where each text lives.
- Keep placeholders like %d, %s, %.1f and %% where they are: the game puts numbers and words there.
- Line limits: about 46 characters for NPC talk, quest lines and messages; about 44 for subtitles.
  Each line of a two-line text is its own entry.
- A "(note: ...)" line under some texts says what to keep or how long it may be.
- Send the file back as it is. Applied with: python tools/texts.py import docs/texts.txt

Example of a change:
#src/main.c#570  ODA THE FARMER: talk 1, line 1
OLD: Gideon trades, Brother Ansel reads runes,
NEW: Gideon sells, Brother Ansel reads runes,

"""


def export_txt():
    rows = all_rows()
    out, cat = [TXT_HEAD], None
    for r in rows:
        if r['cat'] != cat:
            cat = r['cat']; out.append(f"\n==================== {cat.upper()} ====================\n")
        out.append(f"\n#{r['id']}  {r['where']}\nOLD: {r['text']}\nNEW: \n")
        if r['note']:
            out.append(f"(note: {r['note']})\n")
    open(TXT, 'w', encoding='utf-8-sig', newline='\r\n').write(''.join(out))
    print(f'wrote {TXT}: {len(rows)} texts')


def read_txt(path):
    """the rows of docs/texts.txt as [id, category, where, old, new]"""
    rows, cur, begun = [], None, False
    for line in open(path, encoding='utf-8-sig').read().replace('\r\n', '\n').split('\n'):
        if line.startswith('==================== ') and line.strip().endswith('===='):   # (the texts begin at the first category heading: the example above it is not one)
            begun = True; cur = None; continue
        if not begun:
            continue
        if line.startswith('#') and '#' in line[1:]:
            rid = line[1:].split('  ', 1)[0].strip()
            cur = [rid, '', '', None, None]; rows.append(cur)
        elif cur is not None and line.startswith('OLD: '):
            cur[3] = line[5:]
        elif cur is not None and line.startswith('NEW:'):
            v = line[4:]
            v = v[1:] if v.startswith(' ') else v
            cur[4] = v if v.strip() else None
    return rows


def import_(path):
    over = json.load(open(OVERRIDES, encoding='utf-8')) if os.path.exists(OVERRIDES) else {}
    files, changed, problems = {}, 0, []
    for row in (read_txt(path) if path.lower().endswith('.txt') else read_xlsx(path, 'Texts')[1:]):
        rid, cat, where, old, new = row[:5]
        if rid is None or new is None or str(new) == '' or str(new) == str(old):
            continue
        new, old = str(new), str(old)
        if sorted(re.findall(r'%[-+ 0-9.]*[dsfcxu%]', new)) != sorted(re.findall(r'%[-+ 0-9.]*[dsfcxu%]', old)):
            problems.append(f'{rid}: the placeholders differ ("{old}" -> "{new}"); kept the old text'); continue
        rel, key = rid.split('#')
        if rel not in files:
            files[rel] = open(os.path.join(ROOT, rel), encoding='utf-8').read().split('\n')
        lines = files[rel]
        if key.startswith('L'):                          # a subtitle line
            ln = int(key[1:]) - 1
            if lines[ln].rstrip('\r') == old:
                lines[ln] = new; changed += 1
            else:
                problems.append(f'{rid}: the subtitle line has changed since the export; not applied')
            continue
        q = '"' if rel.endswith(('.c', '.h')) else "'"
        safe = new.replace(q, '\\' + q) if q not in old else new
        hit = find_literal(lines, int(key))
        if hit and lines[hit[0]][hit[1] + 1:hit[2] - 1] == old:
            ln, a, b = hit
            lines[ln] = lines[ln][:a + 1] + safe + lines[ln][b - 1:]
        else:                                            # moved: by its old text, if only once in the file
            text = '\n'.join(lines); n = text.count(q + old + q)
            if n != 1:
                problems.append(f'{rid}: "{old}" not found where it was ({n} matches); not applied'); continue
            files[rel] = text.replace(q + old + q, q + safe + q).split('\n')
        changed += 1
        if rel == 'src/items_data.h':
            over[old] = safe
        if rel == PLACE_SRC:                             # the places' names: in the generated headers too
            for cp in PLACE_COPIES:
                p = os.path.join(ROOT, cp)
                if os.path.exists(p):
                    s = open(p, encoding='utf-8').read()
                    open(p, 'w', encoding='utf-8').write(s.replace(f'"{old}"', f'"{safe}"'))
    for rel, lines in files.items():
        open(os.path.join(ROOT, rel), 'w', encoding='utf-8').write('\n'.join(lines))
    json.dump(over, open(OVERRIDES, 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print(f'{changed} texts changed')
    for p in problems:
        print('  ' + p)
    print('then: node tools/cutscene/subs.mjs && ./build.sh')


if __name__ == '__main__':
    if len(sys.argv) > 1 and sys.argv[1] == 'import':
        import_(sys.argv[2] if len(sys.argv) > 2 else TXT)
    elif len(sys.argv) > 1 and sys.argv[1] == 'xlsx':
        export()
    else:
        export_txt()                                   # (the plain text file: it opens anywhere)
