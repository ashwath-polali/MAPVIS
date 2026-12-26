"""What the Finish page asks python for. Every step tells the page as soon as it's there, so nobody looks at a page that stands still."""
import io
import json
import os
import pickle

import cv2
import numpy as np
from PIL import Image
from scipy import ndimage

import breathe
import fit
import island
from handed import Handed
from paint import ISLANDS, Painting, where

# the picture with all the numbers on it is for the engine. the page shows the same on the island itself
island.check_picture = lambda *a: Image.new('RGB', (1, 1))


def png(a, **more):
    out = io.BytesIO()
    Image.fromarray(a).save(out, 'PNG', **more)
    return out.getvalue()


def pictures():
    """reads and writes pictures for the scripts that put the map together"""
    def read(b):
        a = np.array(Image.open(io.BytesIO(bytes(b))).convert('RGBA'))
        return a.shape[1], a.shape[0], a.tobytes()

    def write(w, h, data):
        return png(np.frombuffer(bytes(data), np.uint8).reshape(h, w, 4))
    return read, write


class Near(fit.Match):
    """on a painting that only took the drawing as a sketch everything can be further away than a few pixels"""

    def find(self, m, reach=6):
        return super().find(m, max(reach, 16) if self.same < .93 else reach)


fit.Match = Near


def beside(lv, a, b, away):
    """how high most of the floor next to a line is, on the side that's away from the stairs"""
    a, b, away = (np.asarray(v, float) for v in (a, b, away))
    out, got = np.array([b[1] - a[1], a[0] - b[0]]) / (np.hypot(*(b - a)) or 1), []
    out = -out if out @ (away - a) > 0 else out
    for k in range(1, 10):
        for r in range(2, 18):
            x, y = np.floor(a + (b - a) * k / 10 + out * r + .5).astype(int)
            if 0 <= y < lv.shape[0] and 0 <= x < lv.shape[1] and lv[y, x]:
                got.append(int(lv[y, x]))
                break
    return max(got, key=got.count) if got else 0


def ramp(lv, q):
    """the same stairs the page lays over the floor, from the height at their top to the one at their bottom. gives back where they are"""
    a, b, c, d = (np.asarray(v, float) for v in q)
    low = beside(lv, d, c, a)
    top = beside(lv, a, b, d) or low
    if not top:
        return np.zeros(lv.shape, bool)
    yy, xx = np.mgrid[:lv.shape[0], :lv.shape[1]]
    up, down = (np.abs((r[0] - p[0]) * (yy - p[1]) - (r[1] - p[1]) * (xx - p[0])) / (np.hypot(*(r - p)) or 1) for p, r in ((a, b), (d, c)))
    on = fit.fill(q, lv.shape[::-1])
    lv[on] = np.round(top + ((low or top) - top) * up / np.maximum(up + down, .001))[on]
    return on


class Steps(fit.Fit):
    """the same fit. it shows what it has after every step, and gives away what it knows, so a page that was closed goes on where it was"""
    ALL = ('standing', 'feet', 'ground', 'walkable', 'occluders')
    tell, was = staticmethod(lambda *a: None), None

    def __init__(self, drawing, *a, **k):
        was, Steps.was = Steps.was, None
        self.next = None
        if was is None:
            return super().__init__(drawing, *a, **k)
        had = pickle.loads(was)
        self.__dict__.update(had, d=drawing, fix=drawing.plan.get('fix', {}))
        # somebody pulled the corners of the stairs in the meantime
        if self.next == 'walkable' and had['fix'].get('stairs') != self.fix.get('stairs'):
            self.next = 'ground'
        if self.next != 'standing':
            self.tell('painting', self.p.w, self.p.h, png(self.p.im))
        for step in self.ALL[self.ALL.index(self.next):]:
            getattr(self, step)()
        self.moving = self.places()
        fit.unglow(self.p, [(q['x'], q['y']) for q in self.moving if q['kind'] == 'lamp'])

    def keep(self, step):
        if self.next != step:
            self.next = step
            self.tell('kept', pickle.dumps({k: v for k, v in self.__dict__.items() if k != 'd'}, 5))

    def standing(self):
        self.tell('painting', self.p.w, self.p.h, png(self.p.im))
        self.keep('standing')
        super().standing()

    def feet(self):
        self.keep('feet')
        super().feet()
        for t in self.things:
            # a long thing that stands on one end only, like a spine. past its feet it stands where it goes over the ground
            air = self.d.got['over'].get(str(t['who'])) if t.get('foot') and 'over' not in t else None
            if air:
                front, had = self.standing_line({**t, 'solid': [np.array(q, float) for q in air], 'posts': []})[1], [x for x, _ in t['foot']]
                t['foot'] = sorted(t['foot'] + [(int(x), int(front[x])) for x in np.nonzero(~np.isnan(front))[0] if not had[0] - 2 <= x <= had[-1] + 2])

    def edge(self, t, picture, rest):
        """the outline of something. when the painter made it a lot bigger than it was drawn, its paint goes on further out than the engine looks"""
        tight, m, p, out = super().edge(t, picture, rest), t['m'], self.p, 16
        if self.same > .93 or m.sum() < 400 or t['kind'] in ('bush', 'flowers', 'hedge', 'fence'):
            return tight
        ys, xs = np.nonzero(m)
        at = np.s_[max(0, ys.min() - out - 8):ys.max() + out + 9, max(0, xs.min() - out - 8):xs.max() + out + 9]
        deep, far = ndimage.distance_transform_edt(m)[at], ndimage.distance_transform_edt(~m)[at]
        g = np.full(deep.shape, cv2.GC_BGD, np.uint8)
        g[far <= out] = cv2.GC_PR_BGD
        g[deep > 0] = cv2.GC_PR_FGD
        g[deep > max(3.5, deep.max() * .45)] = cv2.GC_FGD
        g[(rest[at] & (deep == 0) & (far > 1.5)) | ~p.solid[at]] = cv2.GC_BGD
        if (g == cv2.GC_FGD).sum() < 20 or (g == cv2.GC_BGD).sum() < 20:
            return tight
        cv2.setRNGSeed(3)
        try:
            cv2.grabCut(picture[at].copy(), g, None, np.zeros((1, 65)), np.zeros((1, 65)), 4, cv2.GC_INIT_WITH_MASK)
        except cv2.error:
            return tight
        big = np.zeros_like(m)
        big[at] = ndimage.binary_opening(np.isin(g, (cv2.GC_FGD, cv2.GC_PR_FGD)), np.ones((3, 3)))
        ids, many = ndimage.label(big)
        if not many:
            return tight
        big = ndimage.binary_fill_holes(ids == np.bincount(ids[ids > 0]).argmax())
        # it still has to be the same thing, and it has to end somewhere before it runs on into everything else
        whole = big.sum() / m.sum()
        return big if (big & m).sum() > .75 * m.sum() and 1.1 < whole < 2.4 and (big[at] & (far > out - 2)).sum() < .03 * big.sum() else tight

    def settled(self, q, reach=16):
        """how far some water moved. it lies where it looks the most different from what's right around it, and the same all over"""
        lab, (ys, xs), (b, a) = self.p.lab, np.nonzero(q), np.nonzero(fit.grow(q, 7) & ~fit.grow(q, 2))
        best, at = -1e9, (0, 0)
        for dy in range(-reach, reach + 1, 2):
            for dx in range(-reach, reach + 1, 2):
                here, there = (lab[np.clip(y + dy, 0, self.p.h - 1), np.clip(x + dx, 0, self.p.w - 1)] for y, x in ((ys, xs), (b, a)))
                good = np.linalg.norm(here.mean(0) - there.mean(0)) - .5 * np.linalg.norm(here.std(0)) - .25 * np.hypot(dx, dy)
                if good > best:
                    best, at = good, (dx, dy)
        return at

    def wet(self):
        """the water on the painting. the drawing says about where it is, and its color says where it ends. nobody walks through it"""
        out, floor, lab = np.zeros((self.p.h, self.p.w), bool), np.zeros((self.p.h, self.p.w), bool), self.p.lab
        for f in self.floors:
            floor |= f['m']
        key = np.clip(((lab + (0, 128, 128)) / 7).astype(int), 0, 39) @ (1600, 40, 1)
        for q in fit.pieces(self.m.mask(self.d.water & ~self.d.walk), 20):
            q = fit.moved(q, *self.settled(q))
            close, sand = fit.grow(q, 16) & self.p.solid, floor & fit.grow(q, 48) & ~fit.grow(q, 16)
            if sand.sum() < 60:
                out |= q
                continue
            here, there = (ndimage.gaussian_filter(np.bincount(key[m], minlength=64000).reshape(40, 40, 40).astype(float), 1).ravel() / m.sum() for m in (q, sand))
            like = close & (here[key] > 1.6 * there[key]) & (here[key] > 2e-4)
            like = ndimage.binary_opening(ndimage.binary_closing(like, np.ones((3, 3)), 2), np.ones((3, 3)))
            ids, many = ndimage.label(like)
            touch = np.bincount(ids[q], minlength=many + 1)
            touch[0] = 0
            like = ndimage.binary_fill_holes(np.isin(ids, np.nonzero(touch >= 12)[0]))
            out |= like if .35 * q.sum() < like.sum() < 3 * q.sum() else q
        return out

    def level(self):
        """stairs belong to the floor they start on and to the one they lead up to. a third one that's only next to them doesn't count, or nothing fits together"""
        high = lambda i: self.floors[i]['h']
        for i, f in enumerate(self.floors):
            if f['link'] is None:
                continue
            ends = [a if b == i else b for a, b, tied in self.touch if tied and i in (a, b) and self.floors[a if b == i else b]['link'] is None]
            if len({round(high(e) * 2) for e in ends}) < 3:
                continue
            up, low = (min((abs(high(e) - h), high(e)) for e in ends)[1] for h in f['link']['floors'])
            self.touch = [(a, b, tied and not (i in (a, b) and (e := a if b == i else b) in ends and min(abs(high(e) - up), abs(high(e) - low)) > .3)) for a, b, tied in self.touch]
        wet = self.wet()
        for f in self.floors:
            if f['link'] is None:
                f['m'] &= ~wet
        many = len(self.say)
        super().level()
        if len(self.say) == many:
            return
        # too many heights for the game. the high ones are above the low ones anyway, and the brush does the rest
        for f in self.floors:
            if f['link'] is None:
                f['level'] = 40 + 20 * min(3, len({round(g['h'] / 2) for g in self.floors if g['link'] is None and g['h'] < f['h'] - 1.5}))
        for f in self.floors:
            if f['link'] is not None and (ends := sorted({self.floors[e]['level'] for e in f['ends']})):
                f['level'] = ends[0] if len(ends) == 1 else fit.RAMP.get((ends[0], ends[-1]), ends[0] + 10)

    def walkable(self):
        """the page gets the floor of the painting without a single stroke and puts them on top itself, a wall over the end of some stairs took everything behind them away before.
        python does the same after that, so it knows where he gets and what hides him"""
        self.keep('walkable')
        fix, many, self.page = self.fix, (len(self.say), len(self.note)), None
        # a stroke with its own height is only in the plans from the workshop, and the page can't lay it
        high, walk = ([s for s in fix.get('walk', []) if ('level' in s) == on] for on in (True, False))
        self.fix = {**fix, 'walk': high, 'block': []}
        self.even()
        super().walkable()
        found = self.levels
        if walk or fix.get('block') or fix.get('own'):
            self.page = self.over(found, walk, fix.get('block', []), fix.get('own', {}))
            del self.say[many[0]:], self.note[many[1]:]
            super().walkable()
        self.fix = fix
        self.tell('floor', found.tobytes(), json.dumps(fit.whole(self.spots)))

    def over(self, found, walk, block, own):
        """the floor with the stairs somebody pulled himself, then what he brushed, then his walls"""
        lv = found.copy()
        for q in own.values():
            ramp(lv, q)
        on = self.brushed(walk) & (lv == 0)
        if on.any():
            _, (yy, xx) = ndimage.distance_transform_edt(lv == 0, return_indices=True)
            lv[on] = np.maximum(lv[yy[on], xx[on]], 40)
        lv[self.brushed(block)] = 0
        lv = fit.tidy_levels(lv)
        # the engine only knows stairs with one height, the one in the middle
        return np.where(lv % 20, lv // 20 * 20 + 10, lv).astype(np.uint8)

    def brushed(self, strokes):
        on = np.zeros(self.size[::-1], bool)
        for s in strokes:
            if 'box' in s:
                x0, y0, x1, y1 = (max(0, round(v)) for v in s['box'])
                on[y0:y1 + 1, x0:x1 + 1] = True
            else:
                on |= fit.shape(s, self.size)
        return on

    def even(self):
        """every floor has the height it got at first, whatever walked over it since"""
        for f in self.floors:
            f['level'] = f.setdefault('at', f['level'])

    def flights(self, lv, shut):
        """with strokes the floor is ready already"""
        return super().flights(lv, shut) if self.page is None else self.page.copy()

    def stand(self, want, start):
        """with walls all around the start there's no room for a spot, so it stays where it was drawn"""
        super().stand(want, start)
        self.spots.update({k: (round(self.spots[k][0]), round(self.spots[k][1])) for k in want})

    def steps(self):
        """the corners of the stairs on the painting: top left, top right, bottom right and bottom left. somebody can pull them somewhere else"""
        corners = lambda left, right: [[round(float(v), 1) for v in p] for p in (left[0], right[0], right[-1], left[-1])]
        return {f['link']['b']['name']: corners(*f['sides']) for f in self.floors if f['link']}

    def flat_bits(self, m, hand):
        """what of a thing is really the ground, and nobody's legs may disappear behind it. somebody painted floor over it, so the painter left it out,
        or it's a loose bit that runs on into the path without an end, like the edge of a path that has the fence's color"""
        out, lab = np.zeros_like(m), self.p.lab
        ids, many = ndimage.label(m, np.ones((3, 3)))
        count = np.bincount(ids.ravel(), minlength=many + 1)[1:]
        for i, n in enumerate(count):
            one = ids == i + 1
            floor = (self.levels[one] > 0).mean()
            if (one & hand).sum() >= min(6, n):
                gone = hand[one].mean() >= .8
                if not gone and floor > .9:
                    # he only paints what isn't green yet. then the rest of it has to look like the floor next to it
                    near = ndimage.binary_dilation(one, iterations=6) & ~self.any & (self.levels > 0)
                    gone = near.sum() > 11 and np.hypot(*(np.median(lab[one], 0) - np.median(lab[near], 0))[-2:]) < 9
            else:
                gone = n * 4 < count.max() and n > 5 and floor > .95 and self.runs_on(one) > .27
            if gone:
                out |= one
        return out

    def runs_on(self, one):
        """how much of its edge isn't an edge, because the painting goes on in the same color"""
        lab, all_, same = self.p.lab, 0, 0
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0)):
            ys, xs = np.nonzero(np.roll(one, (dy, dx), (0, 1)) & ~one)
            all_ += len(ys)
            same += int((np.linalg.norm(lab[ys, xs] - lab[ys - dy, xs - dx], axis=1) < 3).sum())
        return same / max(1, all_)

    def occluders(self):
        hand = np.zeros(self.levels.shape, bool)
        for s in self.fix.get('walk', []):
            hand |= fit.shape(s, self.size)
        whole = [t['m'] for t in self.things]
        self.any = np.any(whole, 0) if whole else hand
        for t in self.things:
            t['m'] = t['m'] & ~self.flat_bits(t['m'], hand)
        super().occluders()
        for t, m in zip(self.things, whole):
            t['m'] = m
        self.tell('hides', self.plane.tobytes(), json.dumps([int(v) for v in self.rows]))


class Isle(island.Isle):
    """the folder of the engine, with a drawing that came from the page"""

    def draw(self):
        return self.d


class Work:
    """one open island"""

    def __init__(self, plan, tell):
        self.name, Steps.tell = plan['id'], staticmethod(tell)
        self.at, self.f = os.path.join(ISLANDS, self.name), None
        os.makedirs(self.at, exist_ok=True)
        self.plan(plan)

    def plan(self, plan):
        for name, what in (('plan.json', plan), ('life.json', plan.get('life', {}))):
            with open(os.path.join(self.at, name), 'w', encoding='utf8') as f:
                json.dump(what, f)
        self.isle = Isle(self.name)

    def put(self, name, data):
        at = os.path.join(self.at, name)
        os.makedirs(os.path.dirname(at), exist_ok=True)
        with open(at, 'wb') as f:
            f.write(bytes(data))

    def fit(self, size, middle, got, floor, was=None):
        """lays the drawing over the painting. was is what it knew the last time"""
        self.isle.d = Handed(self.isle.plan, size, middle, got, floor).draw()
        made = []
        island.Fit = lambda *a, **k: made.append(Steps(*a, **k)) or made[-1]
        Steps.was = was and was.to_py()
        try:
            island.fit(self.isle)
        except Exception as e:
            if not was:
                raise
            print(f'starts over, because what was kept is no good: {type(e).__name__}: {e}')
            made.clear()
            island.fit(self.isle)
        self.f = made[-1]
        self.moving = list(self.f.moving)
        return self.said()

    def said(self):
        f = self.f
        return json.dumps({'say': f.say, 'note': list(dict.fromkeys(f.note)), 'narrow': f.narrow, 'stairs': f.steps()})

    def again(self, plan):
        """somebody moved the floor with the brush, or a spot. the painting is the same, so only the floor and what hides him are made again"""
        self.plan(plan)
        f = self.f
        self.isle.d = f.d
        stairs = f.fix.get('stairs')
        f.d.plan, f.fix = {**f.d.plan, 'fix': plan.get('fix', {}), 'spots': plan.get('spots', {})}, plan.get('fix', {})
        f.say = [s for s in f.say if s.startswith('the painting is only') or s.startswith('the floors are joined')]
        if f.fix.get('stairs') != stairs:
            f.ground()
        f.walkable()
        f.occluders()
        drop = set(f.fix.get('drop', []))
        f.moving = [q for q in self.moving if q['name'] not in drop]
        island.Fit = lambda *a, **k: f
        island.fit(self.isle)
        return self.said()

    def breathe(self):
        """what moves and glows, and which of it belongs to which place. a place that can't be made is left out, and everything else moves anyway"""
        without = []
        while True:
            isle = Marked(self.name, self.at, without)
            try:
                isle.all()
                break
            except Exception as e:
                if not isle.now or isle.now in without or len(without) > 11:
                    raise
                print(f'{isle.now} stands still, because {type(e).__name__}: {e}')
                without.append(isle.now)
        isle.write()
        return isle.names()

    def one(self, place):
        """only one place, for right away"""
        isle = Alone(self.name, self.at, json.loads(place))
        try:
            isle.all()
        except Exception as e:
            print(f'{isle.now} stands still, because {type(e).__name__}: {e}')
            return b'', b'', 0
        folder = isle.p.out
        isle.p.out = '/one'
        isle.write()
        isle.p.out = folder
        with open('/one/alive.json', 'rb') as f, open('/one/alive.webp', 'rb') as g:
            return f.read(), g.read(), len(isle.marks)


class Seen(list):
    """a list of places. it writes down what every one of them brought, while the engine goes through it"""

    def __init__(self, of, isle, name=lambda q: q.get('name')):
        super().__init__(of)
        self.isle, self.name = isle, name

    def __iter__(self):
        mv, by, before = self.isle.mv, self.isle.by, self.isle.now
        lists = ('sways', 'flows', 'lights', 'vents', 'fountains')
        for q in super().__iter__():
            had = [len(getattr(mv, k)) for k in lists]
            self.isle.now = self.name(q)
            yield q
            for k, n in zip(lists, had):
                if len(getattr(mv, k)) > n:
                    by.setdefault(self.name(q), {}).setdefault(k, []).extend(range(n, len(getattr(mv, k))))
        self.isle.now = before


# red, orange and gold, for leaves on an island where nothing has the color of one
FALL = np.array([(178, 82, 40), (214, 120, 48), (232, 164, 62)])


class Marked(breathe.Island):
    """an island that knows afterwards which light and which water came from where"""

    def __init__(self, name, folder, without=()):
        super().__init__(name, folder)
        self.by, self.now = {}, None
        self.places = Seen([{**q, 'box': q['falls']} if q['kind'] == 'snow' else q for q in self.places if q.get('name') not in without], self)

    def fixed(self, places):
        """it can snow over the whole island. the box of that isn't a thing, and the windows and flowers under it still have to be found"""
        return [{**{k: v for k, v in q.items() if k != 'box'}, 'falls': q['box']} if q['kind'] == 'snow' else q for q in super().fixed(places)]

    def all(self):
        self.claim()
        self.mv.moving = Seen(self.mv.moving, self, lambda t: t['q'].get('name'))
        self.sway()
        self.pour()
        self.shine()
        self.fallen()
        self.smoke()
        self.extras()
        self.small()

    def fallen(self):
        """the game can't go on with leaves that have no color or no spot to start from"""
        mv, places = self.mv, self.places
        common = mv.common

        def colors(m, n):
            got = common(m, n)
            return got if any(c @ breathe.LUM > 50 for c in got) else FALL
        mv.common = colors
        for q in places:
            if q['kind'] == 'leaves':
                self.places, n = [q], len(mv.drift)
                super().fallen()
                self.places, new = places, mv.drift[n:]
                mv.drift[n:] = [d for d in new if d['from'] and d['cells']]
                if len(mv.drift) > n:
                    self.by.setdefault(q.get('name'), {})['loose'] = [n]
        del mv.common

    def animals(self):
        """the game lets out one bird for two spots, and three at the most. whoever clicked once wants to see one, so his bird brings a second spot along"""
        homes = super().animals()
        of = lambda kind: [q for q in self.places if q['kind'] == kind]
        for k, kind in (('gulls', 'perch'), ('cats', 'cat'), ('pigeons', 'pigeons')):
            for i, q in enumerate(of(kind)):
                self.by.setdefault(q.get('name'), {})[k] = [i]
        birds = of('perch')
        for q in [q for q in birds if 'next' in q][:max(0, 2 * min(len(birds), 3) - len(birds))]:
            self.by[q.get('name')]['gulls'].append(len(homes['gulls']))
            homes['gulls'].append([*q['next'], *([q['foot'][1]] if 'foot' in q else [])])
        return homes

    def small(self):
        """the animals, the sparks, the leaves and the snow can be clicked too"""
        for q in self.places:
            k, name, x, y = q['kind'], q.get('name'), q.get('x', 0), q.get('y', 0)
            if k == 'snow' or k == 'leaves' and 'loose' in self.by.get(name, {}):
                at = q['box'] if k == 'snow' else breathe.outline_box(q['over'])
                x, y = (at[0] + at[2]) // 2, (at[1] + at[3]) // 2
                box = [x - 8, y - 8, x + 8, y + 8]
                if k == 'snow':
                    self.by.setdefault(name, {})['snow'] = [0]
            elif k == 'pigeons':
                a, b, c, d = breathe.outline_box(q['spots'])
                box = [a - 5, b - 9, c + 5, d + 2]
            elif k in ('cat', 'perch', 'embers', 'welder'):
                box = [x - 7, y - 12, x + 7, y + 2]
            else:
                continue
            self.marks.append((name, k, [int(v) for v in box]))

    def names(self):
        """every place with the box it can be tapped on"""
        boxes = {}
        for name, kind, box in self.marks:
            a = boxes.setdefault(name, {'name': name, 'kind': kind, 'box': box})
            a['box'] = [min(a['box'][0], box[0]), min(a['box'][1], box[1]), max(a['box'][2], box[2]), max(a['box'][3], box[3])]
        kinds = {q.get('name'): q['kind'] for q in self.places}
        return json.dumps([{**v, 'kind': kinds.get(k, v['kind']), **self.by.get(k, {})} for k, v in boxes.items()])


class Alone(Marked):
    """the painting is read only once, and nothing lives on it but this one place"""
    painting = None

    def __init__(self, name, folder, place):
        if Alone.painting is None or Alone.painting[0] != name:
            Alone.painting = name, Painting(name)
        self.p = p = Alone.painting[1]
        self.at, self.fix, self.by, self.now = folder, {}, {}, None
        self.mv = breathe.Mover(p)
        self.water, self.light = breathe.Water(self.mv), breathe.Lights(self.mv)
        self.places, self.marks, self.snows = Seen([place], self), [], None

    def spread(self, *a):
        return []

    def animals(self):
        return {}


def folder(name):
    return where.map_folder(name)
