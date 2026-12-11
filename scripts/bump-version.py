#!/usr/bin/env python3
"""Stamp one version on every local JS/CSS file the pages load, so after a deploy
browsers fetch a matching set instead of mixing cached old files with new ones.
Run before each commit that changes js/ or css/:  python3 scripts/bump-version.py"""
import re, time, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
ver = time.strftime('%Y%m%d%H%M')
for p in (root / 'js').glob('*.js'):
    s = p.read_text()
    n = re.sub(r"""(from\s+'\./[\w-]+\.js)(\?v=[^']*)?'""", rf"\1?v={ver}'", s)
    if n != s: p.write_text(n)
for p in root.glob('*.html'):
    s = p.read_text()
    n = re.sub(r'''((?:src|href)="(?:js|css)/[\w.-]+\.(?:js|css))(\?v=[^"]*)?"''', rf'\1?v={ver}"', s)
    if n != s: p.write_text(n)
print('version', ver)
