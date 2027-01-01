"""Check the exported frogs against the alignment, independently of the JS fitter."""
import csv
from collections import Counter, defaultdict
from pathlib import Path
from zipfile import ZipFile


def check(path):
    with ZipFile(path) as z:
        def rows(name):
            return csv.DictReader(z.read(name + '.csv').decode('utf-8-sig').splitlines())

        parts = defaultdict(list)
        for row in rows('alignment'):
            parts[int(row['chain'])].append(tuple(float(row[k]) for k in
                ('route_m', 'length_m', 'start_x_m', 'end_x_m')))

        def x(chain, s):
            if chain == '0':
                return 0
            for a, length, u, v in parts[int(chain)]:
                if a-.02 <= s <= a+length+.02:
                    return u+(v-u)*(s-a)/length
            raise AssertionError((chain, s))

        joins = {r['osm_node_index'] for r in rows('junctions')}
        switches = {t['node_index']: t for t in rows('turnouts')}
        assert switches and switches.keys() <= joins
        for node, t in switches.items():
            s, f = float(t['route_m']), float(t['frog_m'])
            assert 6 <= (f-s)*int(t['direction']) <= 48
            gap = x(t['branch_chain'], f)-x(t['through_chain'], f)
            assert abs(abs(gap)-1.508) < .02, (t, gap)
            assert (gap*int(t['direction']) > 0) == (t['hand']=='R')
            if t['paired_node']:
                q = switches[t['paired_node']]
                assert q['paired_node']==node and q['branch_chain']==t['branch_chain']
                assert q['direction']!=t['direction']
        for name in z.namelist():
            if '/junction' in name and name.endswith('.csv'):
                mesh=z.read(name)
                assert b'NaN' not in mesh and b'Infinity' not in mesh
        print(path.stem, len(switches), Counter(t['kind'] for t in switches.values()))
        return switches.values()


def generate():
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page = browser.new_page()
        page.on("pageerror",lambda e:print(e,flush=True))
        page.set_default_timeout(360000)
        page.set_content(Path('Rail.html').read_text())
        for line,start,end,name in [
            ('경부선','서울','영등포','Seoul-Yeongdeungpo'),
            ('경원선','청량리','회기','Cheongnyangni-Hoegi'),
        ]:
            page.select_option('#line',label=line)
            page.fill('#from',start+' · '+line)
            page.fill('#to',end+' · '+line)
            page.click('#find')
            assert page.is_enabled('#save') and '분기기' in page.inner_text('#trackStatus')
            assert page.evaluate('current.list[0].name') == start
            assert page.evaluate('current.list.at(-1).name') == end
            with page.expect_download() as dl:
                page.click('#save')
            dl.value.save_as(Path('..')/(name+'-v018.zip'))
        browser.close()


if __name__ == '__main__':
    import sys
    if '--generate' in sys.argv:
        generate()
    for name in ['Seoul-Yeongdeungpo','Cheongnyangni-Hoegi']:
        ts=check(Path('..')/(name+'-v018.zip'))
        assert {int(t['estimated_number']) for t in ts}=={8,10,12,15}
        for station in ([250,2975] if name.startswith('Seoul') else [250]):
            assert any(abs(float(t['route_m'])-station)<500 and
                       t['through_chain']=='0' for t in ts)
