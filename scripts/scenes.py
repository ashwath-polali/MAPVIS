"""Reads out of the code of the finished islands what stands where when a minigame starts, so the page Scene in MAPVIS shows the real one.

    python scripts/scenes.py <the islands repo> <a folder for it> [island ...]

It writes <island>/tool/stage.json for the first school year, tool/stage-2.json for the second one and so on. Nothing in the islands repo changes.
The paintings are locked in that repo, so when they're open somewhere else, BLHS_ART says where: a folder with islands/<island>/art in it.
"""
import contextlib
import inspect
import io
import json
import math
import os
import random
import re
import subprocess
import sys

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
with open(os.path.join(HERE, "src", "finish", "cast.json"), encoding="utf-8") as f:
    PEOPLE = set(json.load(f)["students"])
WIDE, HIGH, OFF = 640, 300, (24, 42)


def of(repo, isle, year):
    """The scene of one school year, or None when there's no minigame in it."""
    from PIL import Image
    folder = os.path.join(repo, "islands", isle)
    art = os.path.join(os.environ.get("BLHS_ART") or repo, "islands", isle, "art")
    sys.dont_write_bytecode = True
    sys.path[:0] = [folder, repo]
    import grape
    import minigame
    asked, made = {}, []
    was = grape.island
    grape.island = lambda *a, **k: asked.update(k, **dict(zip(("host", "game"), a)))
    # who made it and where stands in the frames under Actor
    init = minigame.Actor.__init__

    def makes(self, *a, **k):
        f, lines = sys._getframe(1), []
        while f:
            if os.path.dirname(os.path.abspath(f.f_code.co_filename)) == folder:
                lines.append((os.path.basename(f.f_code.co_filename), f.f_lineno, f.f_code.co_name))
            f = f.f_back
        self.__dict__["_from"] = lines
        init(self, *a, **k)
    minigame.Actor.__init__ = makes
    minigame._check = lambda picture: None
    minigame._check_tone = lambda name: None
    minigame._pictures_of = lambda picture, move: 8
    try:
        __import__("island")
    finally:
        grape.island = was
    make = asked.get("game")
    if make is None:
        return None
    game = make(year)
    if isinstance(game, type):
        game = game(year)
    random.seed(3)
    minigame._open(game)
    sheets = {n[:-4]: s for n, s in minigame._sheets.items()}
    faded = {}
    for show in game._shows:
        if show and show[0] == "fade":
            faded[show[1]] = show[2]

    def size(look):
        """How big a picture is without the empty space around it."""
        at = os.path.join(art, look + ".png")
        if os.path.exists(at):
            im = Image.open(at).convert("RGBA")
            box = im.getchannel("A").point(lambda a: 255 if a > 100 else 0).getbbox() or (0, 0) + im.size
            return box[2] - box[0], box[3] - box[1]
        for wide, tall, names, _, _ in sheets.values():
            if look in names:
                return wide, tall
        return (32, 60) if look in PEOPLE else (28, 28)

    # what the code calls everything: self.ball, or the third one in self.boys
    called = {}
    for name, value in vars(game).items():
        if name.startswith("_") or name == "me":
            continue
        for i, one in enumerate(value if isinstance(value, (list, tuple)) else value.values() if isinstance(value, dict) else [value]):
            if isinstance(one, minigame.Actor):
                called.setdefault(id(one), (name, i if isinstance(value, (list, tuple, dict)) else None))
    several = {name for name, value in vars(game).items() if isinstance(value, (list, tuple, dict)) and len(value) > 1}
    things, cuts, lists = [], {}, {}

    def put(**t):
        t = {"id": "t%d" % (len(things) + 1), **t}
        things.append(t)
        return t

    def cut(look):
        for sheet, (wide, tall, names, _, whole) in sheets.items():
            if look in names and not os.path.exists(os.path.join(art, look + ".png")):
                cuts[look] = [sheet, wide, tall, names.index(look)] + ([1] if whole else [])
    place = getattr(game, "scene", None)
    if place and os.path.exists(os.path.join(art, place + ".png")) and place != "stage":
        im = Image.open(os.path.join(art, place + ".png"))
        put(name=place.replace("_", " "), kind="thing", look=place, x=WIDE // 2, y=im.height - OFF[1], w=im.width, h=im.height, depth="floor", held=True)
    for back in game.backs or ():
        look, y = back[0], back[1]
        at = os.path.join(art, look + ".png")
        if not os.path.exists(at):
            continue
        im = Image.open(at)
        put(name=look.replace("_", " "), kind="thing", look=look, x=im.width // 2 - OFF[0], y=y + im.height, w=im.width, h=im.height, depth="floor", held=True, **({"later": True} if faded.get(look) == 0 else {}))
    thor = False
    for a in sorted(game._all, key=lambda a: a._id):
        # a shadow somebody made himself is a dark copy of somebody who's there anyway
        if a.tint and 0.05 < (1 if a.alpha is None else a.alpha) < 0.75:
            continue
        name, nth = called.get(id(a), (None, None))
        # teal_2_0 is the picture of somebody who's called teal
        word = re.sub(r"[_-]+", " ", name or re.sub(r"([_-]?\d+)+$", "", a.picture or "").lower() or type(a).__name__.lower())
        if nth is not None and name in several:
            word = "%s %d" % (word, nth + 1)
        x, y, z = float(a.x), float(a.y), float(a.z or 0)
        more = {}
        if a.layer in ("floor", "air"):
            more["depth"] = a.layer
        elif a.layer in ("behind", "screen"):
            more["depth"] = "floor" if a.layer == "behind" else "air"
        if a.angle:
            more["angle"] = round(a.angle)
        if a.alpha is not None and a.alpha < 0.05:
            more["later"] = True
        kind = type(a).__name__
        where = [f for f in getattr(a, "_from", []) if f[2] not in ("__init__",)] or getattr(a, "_from", [])
        if where:
            more["code"] = [where[0][0], where[0][1]]
        if isinstance(a, minigame.Words):
            t = put(name=str(a.text)[:30] or "words", kind="words", x=round(x), y=round(y - z), w=40, h=16, text=str(a.text)[:200], color=a.color if re.fullmatch("#[0-9a-fA-F]{6}", str(a.color)) else "#ffffff", **({"size": a.size} if a.size in (2, 3) else {}), **more)
        elif isinstance(a, minigame.Button):
            t = put(name=word, kind="button", x=round(x), y=round(y - z), w=40, h=26, text=str(a.text)[:200], **more)
        elif isinstance(a, minigame.Box):
            t = put(name=word, kind="box", x=round(x), y=round(y - z), w=max(2, round(a.wide)), h=max(2, round(a.tall)), color=a.color if re.fullmatch("#[0-9a-fA-F]{6}", str(a.color)) else "#9aa0aa", plain=True, **more)
        elif isinstance(a, (minigame.Line, minigame.Key, minigame.Board, minigame.Crowd, minigame.Code)) or a.picture is None:
            continue
        else:
            look, scale = a.picture, float(a.scale or 1)
            cut(look)
            w, h = size(look)
            # x and y are the spot it turns around, and in MAPVIS they're the middle of its feet
            if a.joint == "middle":
                y += h * scale / 2
            elif a.joint == "top":
                y += h * scale
            elif a.joint in ("left", "right"):
                x += w * scale / 2 * (1 if a.joint == "left" else -1)
                y += h * scale / 2
            elif isinstance(a.joint, (tuple, list)):
                x += (w / 2 - a.joint[0]) * scale
                y += (h - a.joint[1]) * scale
            if z and "depth" not in more:
                more["depth"] = "air"
            hero = look == "thor" and (a is game.me or not thor)
            thor = thor or hero
            if hero:
                more.pop("depth", None)
            t = put(name="Thor" if hero else word, kind="thor" if hero else "who" if look in PEOPLE else "thing", x=round(x), y=round(y - z), w=w, h=h,
                    **({} if hero else {"look": look}), **({"scale": round(scale, 3)} if abs(scale - 1) > 0.01 else {}), **({"flip": True} if a.flip else {}), **more)
        if nth is not None and name:
            lists.setdefault(name, []).append(t)
    floor = game.bounds
    kept = {"v": 2, "code": True, "floor": None, "walls": [], "things": things}
    if floor and tuple(floor) != (0, 0, WIDE, HIGH) and all(isinstance(v, (int, float)) for v in floor):
        l, t, r, b = [round(v) for v in floor]
        kept["floor"] = {"x": max(0, l), "y": max(0, t), "w": max(8, r - l), "h": max(4, b - t)}
    for i, (x, y, w, h) in enumerate(game.walls or ()):
        kept["walls"].append({"id": "w%d" % (i + 1), "x": round(x), "y": round(y), "w": round(w), "h": round(h)})
    # everything in self.bottles is one line in the list
    kept["groups"] = {}
    for i, (name, all_) in enumerate((n, l) for n, l in lists.items() if len(l) > 1):
        kept["groups"]["g%d" % (i + 1)] = name.replace("_", " ")
        for t in all_:
            t["group"] = "g%d" % (i + 1)
    if cuts:
        kept["cuts"] = cuts
    # what's on its card in the game, so the Scene can say what it's about
    keys = [[str(k), str(does)] for k, does in (one for one in game.controls or () if isinstance(one, (list, tuple)) and len(one) == 2)]
    kept["card"] = {"title": str(game.title or ""), "how": str(game.how or ""), "keys": keys, "goals": list(game.goals or ()), "school": str(game.school or "")}
    return kept


def main(repo, out, *only):
    repo, out = os.path.abspath(repo), os.path.abspath(out)
    for isle in only or sorted(os.listdir(os.path.join(repo, "islands"))):
        if not os.path.isfile(os.path.join(repo, "islands", isle, "island.py")):
            continue
        said = []
        for year in (1, 2, 3, 4):
            # every one in a python of its own, because the modules of two islands have the same names
            got = subprocess.run([sys.executable, os.path.abspath(__file__), "--one", repo, isle, str(year)], capture_output=True, text=True, encoding="utf-8", timeout=60)
            line = got.stdout.strip().split("\n")[-1] if got.stdout.strip() else ""
            if got.returncode or not line.startswith("{"):
                said.append("%d: %s" % (year, (got.stderr.strip().split("\n") or [""])[-1][:90] or "no minigame"))
                continue
            at = os.path.join(out, isle, "tool", "stage%s.json" % ("" if year == 1 else "-%d" % year))
            os.makedirs(os.path.dirname(at), exist_ok=True)
            with open(at, "w", encoding="utf-8", newline="\n") as f:
                f.write(line)
            said.append("%d: %d things" % (year, len(json.loads(line)["things"])))
        print("%-20s %s" % (isle, ", ".join(said)))


if __name__ == "__main__":
    if sys.argv[1:2] == ["--one"]:
        noise = io.StringIO()
        with contextlib.redirect_stdout(noise):
            got = of(os.path.abspath(sys.argv[2]), sys.argv[3], int(sys.argv[4]))
        print(json.dumps(got) if got else "")
    elif len(sys.argv) < 3:
        print(__doc__)
    else:
        main(*sys.argv[1:])
