"""An island the page has drawn already. The Build page can do more than blocks.py, so the fit gets the page's own drawing, and only what lies behind the pixels is worked out here."""
import math

import numpy as np

from blocks import Drawing, Wrong, strip
from fit import outline
from scene import STEP, THING, TOP, Scene

WALK, LIP, WET, FALL = 1, 2, 4, 8


class Quiet(Scene):
    """knows where everything is, and draws nothing"""
    lay = face = prism = box = drum = dome = ball = wire = card = blot = shade = lambda self, *a, **k: None


class Handed(Drawing):
    """got has the arrays of the page, cut to the paper the painter had, and floor(x, y) says how high the ground is"""

    def __init__(self, plan, size, middle, got, floor):
        super().__init__(plan, size, middle)
        self.s, self.got, self.floor = Quiet(size, middle, self.seed), got, floor
        self.streams, self.pools = [], []

    def ground(self, x, y, below=99):
        h = self.floor(float(x), float(y))
        return None if h is None else float(h)

    def draw(self):
        s, got = self.s, self.got
        for who, up, low in got['joins']:
            b = self.blocks[who - 1]
            a, z, _, side = self.ends(b)
            # both sides of it from one end to the other, and a bridge goes up in the middle. the same as in blocks.py
            n, arch, w = (12, b.get('arch', .9), b.get('wide', 3) / 2) if b['kind'] == 'bridge' else (1, 0, b.get('wide', 3) / 2)
            at = [(a + (z - a) * i / n, up + (low - up) * i / n + arch * math.sin(math.pi * i / n)) for i in range(n + 1)]
            self.links.append({'b': b, 'line': [[(*(p + side * w * k), h) for p, h in at] for k in (1, -1)], 'floors': (up, low)})
        for who, h in got['docks']:
            b = self.blocks[who - 1]
            a, z, d, _ = self.ends(b)
            self.plates.append((strip([a, z], b.get('wide', 2.4)), h, b))
            self.docks.append({'a': (*a, h), 'z': (*z, h), 'd': d, 'who': who})
        s.part, s.who, s.near = got['ground part'], got['ground who'], got['ground near']
        self.lay()
        self.empty = {'part': s.part, 'who': s.who, 'near': s.near}
        s.part, s.who, s.near = got['part'], got['who'].copy(), got['near']
        for b in self.blocks:
            if hasattr(self, 'a_' + b['kind']):
                self.one(b)
        return self

    def lay(self):
        """where the paths, the streams and the pools are. their pixels are there already, this says which one belongs to what"""
        s, flag = self.s, self.got['flag']
        self.x, self.y, self.high = s.world()
        self.u, self.v = (np.clip(((k + 44) * 16).astype(int), 0, 44 * 2 * 16 - 1) for k in (self.x, self.y))
        top = s.part == TOP
        self.walk, self.lip, self.water, self.falls = (np.zeros(top.shape, bool) for _ in range(4))
        self.laid = np.zeros(top.shape, np.int16)
        for b in self.blocks:
            if b['kind'] in ('path', 'patch', 'stream', 'pool'):
                try:
                    getattr(self, 'lay_' + b['kind'])(b, top)
                except Wrong:
                    pass
        self.walk, self.lip, self.water, self.falls = ((flag & k) > 0 for k in (WALK, LIP, WET, FALL))

    def one(self, b):
        """one thing: where it stands, where it touches the ground, and what of it moves or shines"""
        shapes = [p for p in b.get('parts', []) if 'shape' in p]
        plain = {**b, 'parts': [p for p in b['parts'] if 'shape' not in p]} if shapes else b
        quiet, many, sure = self.s, len(self.things), len(self.places)
        real = b['kind'] == 'roof' or any(p.get('hangs') for p in plain.get('parts', []))
        hung = bool(shapes) and all(p.get('hangs') for p in b['parts'])
        if real:
            # what hangs from a crane and what holds a roof up can only be told apart by drawing it
            self.s = Scene(self.size, quiet.middle, self.seed)
        try:
            self.stand(plain)
        except Wrong:
            if not shapes:
                del self.things[many:], self.places[sure:]
        drawn, self.s = self.s, quiet
        if b['kind'] == 'roof':
            quiet.who[(quiet.who == b['who']) & (drawn.who == b['who'] + 1000)] = b['who'] + 1000
        if len(self.things) == many:
            return
        t = self.things[many]
        t['b'] = b
        over = str(b['who']) in self.got['over'] and str(b['who']) not in self.got['solid']
        if shapes and (over or t['high'] or b.get('solid', True)):
            k = 'over' if over or t['high'] else 'solid'
            t[k] = [np.array(q, float) for q in self.got[k].get(str(b['who']), [])]
            if over and 'z' in b:
                # its height counts from the sea, and its foot is on the ground under it
                t['b'], t['high'] = {**b, 'on': t['z'] - (self.ground(*b['at']) or 0)}, True
        if b['kind'] == 'fence' and str(b['who']) in self.got['solid']:
            t['solid'] = [np.array(q, float) for q in self.got['solid'][str(b['who'])]]
        if hung and len(line := outline(thing(self, b['who']))) > 2:
            # cloth, a net or a flag. it sways from its upper edge down
            self.t = t
            self.place('banner', *line[0], outline=line, hangs=True)
        for p in shapes:
            if p.get('lit') and len(p.get('at', [])) == 3:
                x, y = b['at']
                (a, d, e), (w, long, h) = p['at'], p['size']
                X, Y = quiet.at(x + a, y + d, t['z'] + e + h / 2)
                r = max(w, long) * STEP / 2
                self.t = t
                self.place('bulb' if r < 9 else 'glow', X, Y, box=[X - r, Y - h * STEP / 2 - r / 2, X + r, Y + h * STEP / 2 + r / 2])


def thing(d, who):
    """the pixels of one thing on the drawing"""
    return (d.s.who == who) & (d.s.part == THING)
