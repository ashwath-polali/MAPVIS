"""python src/finish/tools/can.py <the folder of the islands repo>

"What your code can do" on the Scene page. Every line in here is one out of a finished game or one of the examples, and this script
looks if it's still in there and if every function in it exists with these arguments. When all of it fits it writes src/finish/can.json.
Whoever adds one: what somebody wants, one plain sentence, the file it's from, the words people look for, and the line.
"""
import ast
import inspect
import json
import os
import re
import sys

ISLES = sys.argv[1]
sys.path.insert(0, ISLES)

ALL = {
    "Show something": [
        ("Puts a picture somewhere", "business/lot.py", "actor image sprite add new", 'self.cat = Actor("cat", 384, 270)'),
        ("Somebody from the school stands there", "chemistry/theme.py", "actor person student people character", 'self.camera_girl = Actor("girl-rain-jacket", 680, 284)'),
        ("Somebody says it in a bubble", "art-club/brush.py", "speech talk text bubble", 'self.artist.say("Hold on, it\'s getting windy.")'),
        ("Says at the top what to do now", "game-design/unfair.py", "text help task hint", 'self.call("Run up his arm!")'),
        ("Big words across the middle", "robotics/match.py", "text title announce", 'self.banner("Climb!", None, 1.4)'),
        ("Small words that drift up and fade", "choir/stairs.py", "text points popup", 'self.float("early", self.thor)'),
        ("Words that stay on the screen", "culinary-arts/days.py", "text label sign write", 'Words("NATIONALS", 486, 38, size=2)'),
        ("An arrow over where he has to go", "latino-club/dance.py", "hint show where next", "self.point(self.host)"),
        ("Stars, confetti, dust, smoke, hearts, drops or sparks fly out", "travel-club/suitcase.py", "particles explosion effect celebrate party", 'self.burst("stars", self.thor, 7)'),
        ("It swells up for a moment", "ap-capstone/defend.py", "effect bigger bounce", "self.ring.pop()"),
        ("It shakes side to side, for a no", "baseball/final.py", "effect wrong shake head", "self.ace.wiggle()"),
        ("It lights up for a moment", "cross-country/shoe.py", "effect blink hit hurt", "self.thor.flash()"),
        ("A bright line around it", "pantherettes/eight.py", "highlight outline glow", "self.thor.lit = True"),
        ("Nobody sees it now, and 1 brings it back", "art-club/ceiling.py", "hide invisible show again transparent", "self.wet.alpha = 0"),
        ("Dyes it in another color", "aapi-club/poles.py", "tint colour paint", 'self.bird.tint = "#d4c4e0"'),
        ("It's gone for good", "aapi-club/poles.py", "delete destroy away", "self.key.remove()"),
        ("A flat block in one color", "aapi-club/lake.py", "rectangle square shape draw", 'self.post = Box(x, y, 3, 26, "#6b4524")'),
        ("A line from one spot to the next", "soccer/halftime.py", "draw rope string route graph", 'cord = Line([(x, -14), (x, y - 40)], "#8a6a44", 1, alpha=0)'),
        ("A small bar over somebody, from 0 to 1", "basketball/one_on_one.py", "health energy progress loading", "guard.bar = 1"),
        ("Something in his hand that he waves", "asb/pack.py", "flag pompom hold carry", 'self.thor = Actor("thor", 470, 294, holds="megaphone", face="north-west")'),
        ("Lots of people who watch", "ap-capstone/defend.py", "audience fans stand stadium", 'self.fans = crowd("hall", colors="mixed")'),
        ("A sheet of paper with rows on it", "psychology/seeing.py", "table list ranking results menu", 'board = Board(rows[:i + 1], 330, 92, title="What you saw", lit=i)'),
        ("Leaves, petals, clouds, birds or a cat that move by themselves", "business/lot.py", "animals weather alive background", 'moves = ["leaves"]'),
    ],
    "Move something": [
        ("Slides it there in so many seconds", "aapi-club/row.py", "animate tween slide smooth", "self.gull.glide(700, 60, 1.2)"),
        ("Somebody walks there", "asb/pack.py", "walk path move person", "self.thor.go_to(606, 292)"),
        ("Goes after the arrow keys or the mouse", "theatre/forest.py", "control player move follow", "self.thor.steer(300, (60, 294, 600, 294))"),
        ("One step closer to a spot, every time", "examples/14-follow", "chase follow enemy", "self.dog.toward(self.mouse[0], self.mouse[1], 4)"),
        ("Throws it there in a curve", "baseball/final.py", "shoot ball arc throw", "self.hat.toss(452, 290, 0.9, 120)"),
        ("Jumps this high, for so many seconds", "french/cheese.py", "jump gravity", "self.thor.jump(84, 0.8)"),
        ("A little hop", "baseball/outfield.py", "jump happy", "self.thor.hop(8)"),
        ("Turns it, slow or fast", "biology/flight.py", "rotate spin angle", "self.bat.turn(0, 0.35)"),
        ("Gets bigger or smaller", "soccer/final.py", "scale size shrink", "self.ball.grow(0.4, 0.45)"),
        ("Plays a move that somebody painted", "soccer/tryouts.py", "animation action kick throw dance", 'self.thor.play("kick")'),
        ("Two things go together from now on", "ap-capstone/says_who.py", "stick fix join wear hold", "self.thor.attach(page, 8, 6)"),
        ("He carries it on his head", "theatre/forest.py", "pick up take grab", "self.thor.lift(crown)"),
        ("He lets go of what he carries", "examples/12-carry", "put down drop", "for pom in self.thor.drop():"),
        ("Flies into something and is gone", "french/raccoon.py", "collect pick up coin", "self.key.fly_into(t, 0.3)"),
        ("Swings all the time, like a lamp on a rope", "aapi-club/canal.py", "pendulum hang", 'self.lamp = Actor("lantern", 0, 0, joint="top", shadow=False, swings=6)'),
        ("Floats up and down, like a balloon", "travel-club/suitcase.py", "hover fly air", 'self.plane = Actor("seaplane", 540, 250, hovers=4, shadow=False)'),
        ("Everybody jumps and cheers", "cross-country/mud.py", "win happy fans celebrate", "self.cheer(self.fans, 1)"),
        ("Looks the other way", "golf/range.py", "mirror turn around left right", "self.sheep.flip = True"),
        ("Under everybody, and air is over everybody", "soccer/pink_out.py", "layer order depth above below", 'self.mark.layer = "floor"'),
        ("Stops whatever it's doing", "biology/escape.py", "end cancel halt", "self.him.stop()"),
    ],
    "Ask the player": [
        ("What the keys do. It's on the start sign", "biology/flight.py", "controls arrows keyboard help", 'controls = [("arrows", "fly"), ("space", "call")]'),
        ("He pressed a key", "examples/10-jump", "keyboard space button input", 'def press(self, key):\n    if key == "space":\n        self.thor.jump()'),
        ("As long as he holds a key", "hosa/beat.py", "keyboard space down hold input", 'if self.held("space") or self.mouse_down:'),
        ("He clicked, and thing is what he hit", "examples/08-click", "mouse tap touch input", "def click(self, x, y, thing):"),
        ("Something he can click", "french/cake.py", "mouse button tap", 'self.truck = Actor("cake_truck", 214, GROUND, shadow=False, clicks=True)'),
        ("A sign to click", "asb/sumner.py", "button choice menu", 'self.button = Button("Wave!", 320, 272, "e")'),
        ("Waits until he clicks something", "examples/11-order", "mouse choose pick answer question quiz", "clicked = yield self.clicked()"),
        ("Where his mouse is", "examples/14-follow", "pointer cursor position", "if self.mouse:"),
        ("Space does something when he's next to it", "examples/12-carry", "use talk interact pick up near", "self.spot(pom, self.pick_up)"),
        ("Two of them touch", "examples/16-flashlight", "collision hit touch close distance", "if self.flashlight.near(self.battery, 20):"),
        ("Shows which key to press", "ap-capstone/flood.py", "hint keyboard teach help", 'self.show_key("space", self.thor)'),
        ("Somebody he moves with the arrows", "asb/parade.py", "player thor walk control", "self.player(230, 226, speed=190)"),
        ("Nobody can move him now", "ap-capstone/shelves.py", "stop control freeze scene", "self.me = None"),
    ],
    "Sound": [
        ("Plays a sound", "aapi-club/drummer.py", "noise effect audio", 'self.sound("pop")'),
        ("What you hear around your game: gym, stadium, hall, kids, pool, fair, sea", "asb/pack.py", "background noise ambient people", 'sounds_like = "gym"'),
        ("Something heavy lands, with dust", "gymnastics/inches.py", "impact fall boom", "thor.thump(3)"),
        ("Which instruments play in your game", "pantherettes/clockwork.py", "music drums trumpet", 'instruments = "snare bass-drum"'),
        ("One note", "choir/stairs.py", "music tone piano melody", 'self.note("C3", 0.4, "timpani", 0.8)'),
        ("One hit on a drum", "aapi-club/drummer.py", "music beat rhythm", 'self.drum("bass-drum")'),
        ("Plays a song you wrote", "pantherettes/giants.py", "music melody loop background", "self.song = self.music(COUNT, tempo, again=True)"),
        ("An instrument that sounds until you stop it", "band/brass.py", "music voice tone long", "self.sound_of = self.voice(self.instrument)"),
    ],
    "Hearts and points": [
        ("That was right: points and a shine", "ap-capstone/library.py", "score win correct", "self.good(self.thor, 10)"),
        ("That was wrong", "ap-capstone/defend.py", "mistake miss lose", "self.bad(self.thor)"),
        ("One more point, and nothing else happens", "atc/screen.py", "score add count", "self.score += 1"),
        ("How many hearts he starts with", "examples/09-falling", "lives health life", "lives = 3"),
        ("He loses a heart", "examples/09-falling", "lives health hurt damage die", "self.lives = self.lives - 1"),
        ("Points for one, two and three stars", "examples/16-flashlight", "stars score goal", "goals = (50, 150, 300)"),
        ("Something to do for each star", "psychology/seeing.py", "stars goal task mission", 'goals = ("Catch 85", "Catch 110", "Catch 132")'),
        ("He gets star 1, 2 or 3", "aapi-club/waves.py", "stars win reward", "self.earn(i + 1)"),
        ("Shows how many of how many", "art-club/ant.py", "count progress left", "self.goal(self.drawn, 8)"),
        ("Remembers his best for the next time", "math-club/hill.py", "record high score save", 'self.best("dots", self.hits)'),
        ("The names of the two teams", "flag-football/long_ball.py", "versus match score", 'sides = ("BLHS", "Sumner")'),
        ("The other team gets points", "soccer/pink_out.py", "versus opponent score", "self.theirs += 1"),
        ("The game is over, with a last sentence", "french/boots.py", "end win lose game over", 'self.finish("Fin", "The ogre still has his castle.")'),
    ],
    "Light and dark": [
        ("How dark it is, from 0 to 1", "art-club/ant.py", "night dark evening", "darkness = 0.6"),
        ("Gets darker or lighter while they play", "ap-capstone/defend.py", "night dark sunrise morning", "self.darkness = 0.5"),
        ("A light where you painted a lamp", "business/lot.py", "lamp window candle glow", "self.bulb = Actor(None, 12, 124, shines=90)"),
        ("He shines, so people see what's around him", "cheer/stand.py", "lamp flashlight glow torch", "self.thor.shines = 46"),
        ("A flashlight that goes after the mouse", "examples/16-flashlight", "torch lamp pointer", "self.flashlight.x = self.mouse[0]"),
    ],
    "Camera": [
        ("The view goes along with him", "aapi-club/poles.py", "scroll follow long level", "self.follow(self.thor, 90)"),
        ("The view is somewhere else at once", "baseball/final.py", "scroll move jump", "self.camera = 146"),
        ("What's far away goes slower than the ground", "hosa/under.py", "parallax layers background scroll", 'backs = [("under_wall", -42, 0.45), ("under_floor", 198, 1)]'),
        ("One picture in the back goes away slowly", "theatre/yesand.py", "background change blend night", 'self.fade("storm", 0, 3)'),
        ("The screen shakes", "aapi-club/waves.py", "earthquake hit impact", "self.shake(4)"),
        ("Slow motion, and the view gets close", "ap-capstone/shelves.py", "zoom slow time", "self.slow(1.1, thor)"),
        ("Everything stops for a blink, so a hit feels big", "baseball/catcher.py", "pause impact hit", "self.freeze(0.1)"),
        ("Stays where it is when the view moves", "track-field/meet.py", "screen fixed button hud", 'self.skip = Button("Skip", 590, 252, key="enter", layer="screen")'),
        ("Holes in the wall. Whoever has layer behind stands in them", "cheer/stand.py", "window people outside", "windows = ((467, 14, 69, 26),)"),
    ],
    "Time and luck": [
        ("The time runs down", "flag-football/first_game.py", "timer countdown clock seconds", "clock = 90"),
        ("Gives him more time, or less", "asb/parade.py", "timer countdown clock seconds", "self.clock = 14"),
        ("The time is over", "ap-capstone/says_who.py", "timer countdown clock end", "def time_up(self):"),
        ("Later, but only once", "aapi-club/row.py", "timer delay wait seconds", "self.after(4, self.nap)"),
        ("Again and again", "ap-capstone/says_who.py", "timer repeat loop spawn seconds", "self.every(6.5, self.storm)"),
        ("Waits half a second", "aapi-club/drummer.py", "timer pause sleep delay", "yield 0.5"),
        ("Waits until something is true", "baseball/catcher.py", "pause when", "yield self.until(lambda: b.over)"),
        ("Starts a function that has yields in it", "skillsusa/bridge.py", "parallel same time script", "self.run(self.bug())"),
        ("Ends what every, after or run started", "baseball/final.py", "stop timer repeat", "self.cancel(one)"),
        ("60 times a second", "examples/09-falling", "loop frame always tick", "def update(self, dt):"),
        ("Easy at first and hard at the end", "french/raccoon.py", "difficulty faster level", "yield self.harder(0.9, 0.5)"),
        ("Only in year 3 and 4", "robotics/match.py", "level year difficulty", "if self.level > 2:"),
        ("True about half of the time", "ap-capstone/flood.py", "random luck coin dice", "up = chance(0.5)"),
        ("Any one of them", "aapi-club/row.py", "random luck pick choose", "kid = random.choice(self.kids)"),
        ("A number you don't know before", "examples/14-follow", "random luck dice spot", "thing.x = random.randint(40, 600)"),
        ("The same ones in another order", "ap-human-geo/postcards.py", "random mix cards", "new = shuffled(pile)"),
    ],
    "Before it starts": [
        ("One sentence about how you play it", "psychology/seeing.py", "rules help sign", 'how = "Friends throw things at you from three sides. Catch them with your net."'),
        ("Plays by itself behind the start sign, so people see how it works", "aapi-club/drummer.py", "tutorial show example preview", "def demo(self):"),
        ("In demo: presses a key or clicks something", "aapi-club/row.py", "tutorial preview", 'yield self.tap("up")'),
        ("In demo: holds a key down", "theatre/heart.py", "tutorial preview", 'yield self.hold("c", 1)'),
        ("In demo: drags the mouse", "baseball/catcher.py", "tutorial preview", "yield self.swipe((self.x, self.y), BOX, seconds=0.45)"),
        ("Where the start sign hangs", "ap-human-geo/postcards.py", "title position", 'sign = "right"'),
        ("A sentence about the school for the end", "french/raccoon.py", "learn fact club class", 'school = "In French II you still act things out in class."'),
    ],
}

import grape  # noqa: E402
import minigame  # noqa: E402

GAME, ACTORS = minigame.Game, [minigame.Actor, minigame.Words, minigame.Line, minigame.Crowd, minigame.Ball, minigame.Song, minigame.Voice]
# an actor only exists in a game, so there's an empty one
minigame._game = GAME()
# what every actor has when it's new
ACTOR = set(vars(minigame.Actor("x"))) | {n for c in ACTORS for n in dir(c)}
# what's no actor in these lines
OWN = {"pick_up", "nap", "storm", "bug", "kids", "drawn", "hits", "panes", "fans"}
FREE = {"range", "len", "min", "max", "abs", "int"}
wrong = []


def fits(what, call, me):
    """If somebody can call it like that. me is 1 when self comes first and nobody writes it."""
    try:
        inspect.signature(what).bind(*[None] * (len(call.args) + me), **{k.arg: None for k in call.keywords})
    except TypeError as e:
        return str(e)


def look(line):
    """What's wrong with one line, or nothing."""
    text = line + ("\n        pass" if line.count("\n") else "\n    pass") if line.rstrip().endswith(":") else line
    try:
        tree = ast.parse("def f(self):\n" + "\n".join("    " + r for r in text.split("\n")))
    except SyntaxError as e:
        return "no python: %s" % e
    for d in ast.walk(tree):
        if isinstance(d, ast.FunctionDef) and d.name != "f":
            own = getattr(GAME, d.name, None)
            if not own:
                return "no game has a function called %s" % d.name
            if list(inspect.signature(own).parameters) != [a.arg for a in d.args.args]:
                return "%s has other arguments" % d.name
        if isinstance(d, ast.Call):
            k = d.func
            if isinstance(k, ast.Name):
                if k.id in FREE:
                    continue
                what = getattr(minigame, k.id, None) or getattr(grape, k.id, None)
                if not what:
                    return "there is no %s" % k.id
                bad = fits(what.__init__ if inspect.isclass(what) else what, d, int(inspect.isclass(what)))
                extra = [a.arg for a in d.keywords if k.id in ("Actor", "Box", "Button", "Line", "Words") and a.arg not in ACTOR and a.arg not in inspect.signature(what.__init__).parameters]
                if bad or extra:
                    return bad or "nobody has %s" % extra[0]
            elif isinstance(k, ast.Attribute):
                if isinstance(k.value, ast.Name) and k.value.id == "random":
                    import random
                    if not hasattr(random, k.attr):
                        return "random has no %s" % k.attr
                    continue
                mine = isinstance(k.value, ast.Name) and k.value.id == "self"
                whats = [getattr(c, k.attr) for c in ([GAME] if mine else ACTORS) if hasattr(c, k.attr)]
                # self.run(self.bug()) starts one of his own
                if not whats and mine and not d.args:
                    continue
                if not whats:
                    return "there is no %s" % k.attr
                bad = [fits(w, d, 1) for w in whats]
                if all(bad):
                    return bad[0]
        if isinstance(d, (ast.Assign, ast.AugAssign)):
            for t in d.targets if isinstance(d, ast.Assign) else [d.target]:
                if isinstance(t, ast.Name) and line.startswith(t.id + " = ") and isinstance(d.value, (ast.Constant, ast.Tuple, ast.List)) and not hasattr(GAME, t.id):
                    return "no game has %s" % t.id
                if isinstance(t, ast.Attribute) and not isinstance(d.value, ast.Call):
                    game = isinstance(t.value, ast.Name) and t.value.id == "self"
                    if t.attr not in (set(dir(GAME)) | set(vars(GAME())) if game else ACTOR):
                        return "nobody has %s" % t.attr


def who(line):
    """The one in the line that does something, like gull in self.gull.glide(700, 60, 1.2). The page puts in whoever is chosen there."""
    if "\n" in line or line.endswith(":") or re.match(r"self\.\w+ = ", line):
        return None
    names = [d.attr for d in ast.walk(ast.parse(line)) if isinstance(d, ast.Attribute) and isinstance(d.value, ast.Name) and d.value.id == "self" and not hasattr(GAME, d.attr)]
    return names[0] if len(set(names)) == 1 and re.search(r"self\.%s(\.\w|[,)])" % names[0], line) and names[0] not in OWN else None


def bare(row):
    return re.sub(r"\s+#.*$", "", row.strip())


def where(at, line):
    """The row of the file it's in, counted from 1."""
    path = os.path.join(ISLES, at, "island.py") if at.startswith("examples/") else os.path.join(ISLES, "islands", at)
    rows = [bare(r) for r in open(path, encoding="utf-8").read().split("\n")]
    want = [r.strip() for r in line.split("\n")]
    for i in range(len(rows)):
        if rows[i:i + len(want)] == want:
            return i + 1


def titles(at, row):
    """What the island is called, and the game the line is in."""
    if at.startswith("examples/"):
        return "Examples", at.split("/")[1].replace("-", " ")
    isle, name = at.split("/")
    called = json.load(open(os.path.join(ISLES, "islands", isle, "island.json"), encoding="utf-8"))["name"]
    tree, best = ast.parse(open(os.path.join(ISLES, "islands", at), encoding="utf-8").read()), None
    for c in tree.body:
        if isinstance(c, ast.ClassDef):
            for a in c.body:
                if isinstance(a, ast.Assign) and getattr(a.targets[0], "id", "") == "title":
                    v = a.value.values[0] if isinstance(a.value, ast.Dict) else a.value
                    if isinstance(v, ast.Constant) and (best is None or c.lineno <= row):
                        best = v.value
    return called, best


out = []
for want, rows in ALL.items():
    for say, at, words, line in rows:
        bad, row = look(line), where(at, line)
        if bad or not row:
            wrong.append("%s: %s" % (line.split("\n")[0], bad or "isn't in %s" % at))
            continue
        isle, game = titles(at, row)
        out.append({"want": want, "say": say, "line": line, "at": at, "row": row, "island": isle, **({"game": game} if game else {}), **({"who": who(line)} if who(line) else {}), "words": words})
if wrong:
    sys.exit("\n".join(wrong))
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "can.json"), "w", encoding="utf-8", newline="\n") as f:
    f.write("[\n" + ",\n".join(json.dumps(o, ensure_ascii=False) for o in out) + "\n]\n")
print(len(out), "lines,", len({o["at"].split("/")[0] for o in out}), "islands,", sum("game" not in o for o in out), "without a title")
