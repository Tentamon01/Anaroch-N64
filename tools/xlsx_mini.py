"""A small .xlsx writer and reader with the standard library only (tools/texts.py): inline strings, four cell styles
(plain, bold, grey, yellow), column widths, a frozen pane and a filter; the reader takes Excel's shared strings too."""
import re
import zipfile
import xml.etree.ElementTree as ET

NS_M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
NS_R = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'


def _esc(t):
    return str(t).replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;').replace('"', '&quot;')


def _col(i):
    return chr(65 + i)


def _sheet_xml(rows, styles, widths, freeze, filt):
    cols = ''.join(f'<col min="{i}" max="{i}" width="{w}" customWidth="1"/>' for i, w in enumerate(widths, 1))
    view = ''
    if freeze:
        xs, ys, tl = freeze
        view = (f'<sheetViews><sheetView workbookViewId="0"><pane xSplit="{xs}" ySplit="{ys}" topLeftCell="{tl}" '
                f'activePane="bottomRight" state="frozen"/></sheetView></sheetViews>')
    body = []
    for r, row in enumerate(rows, 1):
        st = styles[r - 1]
        cells = []
        for c, v in enumerate(row):
            s = st[c] if isinstance(st, list) else st
            ref = f'{_col(c)}{r}'
            if v is None or v == '':
                cells.append(f'<c r="{ref}" s="{s}"/>')
            else:
                cells.append(f'<c r="{ref}" s="{s}" t="inlineStr"><is><t xml:space="preserve">{_esc(v)}</t></is></c>')
        body.append(f'<row r="{r}">{"".join(cells)}</row>')
    af = f'<autoFilter ref="{filt}"/>' if filt else ''
    return f'{HEAD}<worksheet xmlns="{NS_M}">{view}<cols>{cols}</cols><sheetData>{"".join(body)}</sheetData>{af}</worksheet>'


STYLES = (f'{HEAD}<styleSheet xmlns="{NS_M}">'
          '<fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts>'
          '<fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'
          '<fill><patternFill patternType="solid"><fgColor rgb="FFEEEEEE"/></patternFill></fill>'
          '<fill><patternFill patternType="solid"><fgColor rgb="FFFFF2A8"/></patternFill></fill></fills>'
          '<borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4">'
          '<xf fontId="0" fillId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
          '<xf fontId="1" fillId="0" applyFont="1"/>'
          '<xf fontId="0" fillId="2" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
          '<xf fontId="0" fillId="3" applyFill="1" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>'
          '</cellXfs></styleSheet>')


def write_xlsx(path, sheets):
    """sheets: [(name, rows, styles, widths, freeze, filter)]; a style per row (or a list per cell): 0 plain, 1 bold,
    2 grey, 3 yellow"""
    n = len(sheets)
    with zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('[Content_Types].xml', HEAD + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
                   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                   '<Default Extension="xml" ContentType="application/xml"/>'
                   '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
                   '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'
                   + ''.join(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
                             for i in range(1, n + 1)) + '</Types>')
        z.writestr('_rels/.rels', HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>'
                   '</Relationships>')
        names = ''
        for i, s in enumerate(sheets):
            if s[5]:
                a, b = s[5].split(':')
                names += (f'<definedName name="_xlnm._FilterDatabase" localSheetId="{i}" hidden="1">'
                          f"'{_esc(s[0])}'!${a[0]}${a[1:]}:${b[0]}${b[1:]}</definedName>")
        z.writestr('xl/workbook.xml', HEAD + f'<workbook xmlns="{NS_M}" xmlns:r="{NS_R}"><sheets>'
                   + ''.join(f'<sheet name="{_esc(s[0])}" sheetId="{i}" r:id="rId{i}"/>' for i, s in enumerate(sheets, 1))
                   + '</sheets>' + (f'<definedNames>{names}</definedNames>' if names else '') + '</workbook>')
        z.writestr('xl/_rels/workbook.xml.rels', HEAD + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                   + ''.join(f'<Relationship Id="rId{i}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{i}.xml"/>'
                             for i in range(1, n + 1))
                   + f'<Relationship Id="rId{n + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
                   '</Relationships>')
        z.writestr('xl/styles.xml', STYLES)
        for i, (name, rows, st, widths, freeze, filt) in enumerate(sheets, 1):
            z.writestr(f'xl/worksheets/sheet{i}.xml', _sheet_xml(rows, st, widths, freeze, filt))


def read_xlsx(path, sheet_name, ncols=6):
    """a sheet's rows as lists of strings (None for an empty cell)"""
    ns = {'m': NS_M, 'r': NS_R}
    z = zipfile.ZipFile(path)
    shared = []
    if 'xl/sharedStrings.xml' in z.namelist():
        for si in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('m:si', ns):
            shared.append(''.join(t.text or '' for t in si.iter('{%s}t' % NS_M)))
    wbx = ET.fromstring(z.read('xl/workbook.xml'))
    rels = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
    rid = next(s.get('{%s}id' % NS_R) for s in wbx.find('m:sheets', ns) if s.get('name') == sheet_name)
    target = next(r.get('Target') for r in rels if r.get('Id') == rid).lstrip('/')
    if not target.startswith('xl/'):
        target = 'xl/' + target
    out = []
    for row in ET.fromstring(z.read(target)).find('m:sheetData', ns).findall('m:row', ns):
        vals = {}
        for c in row.findall('m:c', ns):
            col = re.match(r'[A-Z]+', c.get('r')).group(0)
            t, v = c.get('t'), None
            if t == 'inlineStr':
                v = ''.join(x.text or '' for x in c.iter('{%s}t' % NS_M))
            elif t == 's':
                v = shared[int(c.find('m:v', ns).text)]
            elif c.find('m:v', ns) is not None:
                v = c.find('m:v', ns).text
            vals[ord(col[-1]) - 65] = v
        out.append([vals.get(i) for i in range(ncols)])
    return out
