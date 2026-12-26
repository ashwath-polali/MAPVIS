"""Keeps only what the Finish page needs of the libraries, so a student loads 14 MB of them and not 40, and writes down whose work it is.

python trim.py <folder with the wheels> <where the zips go> <the engine's folder>
"""
import os
import re
import sys
import zipfile

JUNK = re.compile(r'(/tests/|/testing/|\.pyi$|\.pxd$|\.a$|\.h$|/include/|/f2py/|RECORD$|/data/|\.typed$|_cytest|_ctest|/cobyqa/|array_api_compat/(torch|dask|cupy))')
LICENSE = re.compile(r'(LICEN[SC]E|COPYING|NOTICE|AUTHORS)[^/]*(?<!\.xml)$', re.I)
WHEELS = {
    'numpy': ('numpy-', None, {'numpy/f2py/__init__.py': '', 'numpy/testing/__init__.py': ''}),
    'scipy': ('scipy-', r'scipy/(_lib|ndimage)/|scipy/[^/]+$', {'scipy/special/__init__.py': '# only rotate() needs these two\nimport numpy as np\ncosdg = lambda a: np.cos(np.deg2rad(a))\nsindg = lambda a: np.sin(np.deg2rad(a))\n'}),
    'pillow': ('pillow-', None, {}),
    'opencv': ('opencv_python-', None, {}),
    # only the way through a picture, and none of what the rest of it loads
    'skimage': ('scikit_image-', r'skimage/graph/(_mcp|heap)\.', {'skimage/__init__.py': '', 'skimage/graph/__init__.py': 'from ._mcp import MCP_Geometric\n', 'skimage/_shared/__init__.py': '', 'skimage/_shared/utils.py': 'from warnings import warn\n'}),
}


def pack(name, wheel, keep, more, out):
    """the zip, and what its people want everybody to read"""
    licenses, path = [], os.path.join(out, name + '.zip')
    with zipfile.ZipFile(wheel) as z, zipfile.ZipFile(path, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as w:
        for i in z.infolist():
            if LICENSE.search(i.filename) and not i.is_dir():
                licenses.append((i.filename, z.read(i.filename).decode('utf8', 'replace')))
            if i.is_dir() or JUNK.search('/' + i.filename) or i.filename in more or (keep and not re.match(keep, i.filename)):
                continue
            w.writestr(zipfile.ZipInfo(i.filename, (2026, 1, 1, 0, 0, 0)), z.read(i.filename), zipfile.ZIP_DEFLATED, 9)
        for n, text in more.items():
            w.writestr(zipfile.ZipInfo(n, (2026, 1, 1, 0, 0, 0)), text, zipfile.ZIP_DEFLATED, 9)
    print(f'{name}.zip, {os.path.getsize(path) // 1024} KB')
    return licenses


ABOUT = """The Finish page of MAPVIS runs on the free parts below, and these are their licenses.
Each license is only for the parts named above it, and not for anything else in MAPVIS or in the game.

Pyodide and the libraries for Python are the ones the Pyodide project gives out. Nothing in them was changed, and the parts this page never uses were left out.
Where their source is: https://github.com/pyodide/pyodide/tree/0.29.3 and https://github.com/pyodide/pyodide-recipes
"""
PIXI = ('earcut', 'eventemitter3', 'gifuct-js', 'ismobilejs', 'parse-svg-path', 'pixi.js', '@pixi/colord', 'tiny-lru', '@xmldom/xmldom')
LINE = '=' * 80


def licenses(libs, out, engine):
    """one text file with all of them, next to what they are for"""
    own = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'licenses')
    text = lambda n: open(os.path.join(own, n + '.txt'), encoding='utf8').read()
    parts = [('Pyodide 0.29.3', text('pyodide')), ('Python 3.13.2', text('python')), ('Emscripten, which Pyodide is built with', text('emscripten'))]
    for name, all_ in libs.items():
        seen = []
        for _, t in all_:
            if t.strip() not in seen:
                seen.append(t.strip())
        parts.append((name.replace('-', ' '), ('\n\n' + '-' * 80 + '\n\n').join(seen)))
    # the engine has the ones of everything that draws, and of everything that makes a sound
    his = re.split(rf'{LINE}\n(.{{1,400}}?)\n{LINE}\n', open(os.path.join(engine, 'public/licenses.txt'), encoding='utf8').read(), flags=re.S)[1:]
    parts += [(name, t) for name, t in zip(his[::2], his[1::2]) if any(n.rsplit(' ', 1)[0] in PIXI for n in name.split('\n'))]
    heard = [r for r in open(os.path.join(engine, 'public/sfx/LICENSES.txt'), encoding='utf8') if re.match(r'\| `(step-(wood|stone|grass|sand|dirt|snow)|splash-big|wave|bell|gull)\.ogg`', r)]
    parts.append(('The sounds, all CC0 1.0, so everybody may use them', ''.join(re.sub(r'<br>', ', ', r) for r in heard)))
    with open(os.path.join(out, 'LICENSES.txt'), 'w', encoding='utf8', newline='\n') as f:
        f.write(ABOUT + ''.join(f'\n{LINE}\n{n}\n{LINE}\n\n{t.strip()}\n' for n, t in parts))
    print(f'LICENSES.txt, {len(parts)} parts')


def trim(wheels, out, engine):
    os.makedirs(out, exist_ok=True)
    said = {}
    for name, (starts, keep, more) in WHEELS.items():
        wheel = next(f for f in os.listdir(wheels) if f.startswith(starts))
        said[wheel.split('-cp')[0]] = pack(name, os.path.join(wheels, wheel), keep, more, out)
    licenses(said, out, engine)


if __name__ == '__main__':
    trim(*sys.argv[1:4])
