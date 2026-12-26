"""Play to a beat. A duck makes one hop on every beat, and the fourth hop ends on the drum.

Three things to change first:
1. Easy:   write your own SONG, and try SPEED = 130.
2. Medium: T is a turtle. It hops half as far, so it needs eight beats, and it's worth 30.
3. Hard:   after six hits in a row a second drum plays along, until he misses one.
"""
import math

from grape import island
from minigame import Actor, Game, people

FANS = people(["girl-curls", "boy-red-hair", "girl-braids", "boy-letterman", "girl-headscarf", "boy-hoodie"])
SPEED = 100                                      # beats in a minute
# R is a duck from the right, L is one from the left, and - is a beat without a duck
SONG = """
R - - - R - - - R - R - R - R -
R - R R R - R R - - L - - - L -
L - L - R - R - L L - R R - L -
R L R L R - L L R - R L R L R L
""".split()


class DuckParade(Game):
    title = "The duck parade"
    how = "Hit the drum when a duck lands on it."
    controls = [("right", "for a duck from the right"), ("left", "for one from the left")]
    scene = "deck-night"
    instruments = "sticks bass-drum snare cymbal"
    goals = (250, 700, 1200)

    def start(self):
        self.fans = [Actor(name, x, 168) for name, x in zip(FANS, (90, 160, 230, 410, 480, 550))]
        self.thor = Actor("thor", 320, 178, face="south")
        self.tom = Actor("drum", 320, 200)
        self.ducks = []
        self.beat = self.next = 0                # how many beats went by, and which one of SONG comes next

    def play(self):
        self.music({"sticks": "x x x x"}, SPEED, again=True)
        self.show_key("right")
        yield self.until(lambda: self.beat > 24)
        self.banner("Now from the left too", "Press the arrow for the side the duck comes from.", 1.8)
        self.show_key("left")
        yield self.until(lambda: self.beat > 48)
        self.banner("Last part", "Every duck is worth double now.", 1.4)
        yield self.until(lambda: self.beat > len(SONG) + 5)
        self.drum("cymbal")
        self.cheer()
        self.burst("confetti", self.tom, 40)
        yield 1
        self.finish("That was the last duck")

    def press(self, key):
        side = {"right": 1, "left": -1}.get(key, 0)
        self.thor.hop(8)
        self.tom.pop()
        self.drum("bass-drum" if side == 1 else "snare")
        # 0.4 is how far off he can be. That's a quarter of a second
        there = [d for d in self.ducks if d.side == side and abs(self.beat - d.start - 4) < 0.4]
        if there:
            self.good(self.thor, 20 if self.beat > 48 else 10)
            self.leaves(there[0])
        else:
            self.bad(self.thor, "Missed", minus=10)

    def leaves(self, duck):
        """It jumps off the drum and into the water."""
        self.ducks.remove(duck)
        duck.toss(320 - 150 * duck.side, 350, 0.8, 110)

    def update(self, dt):
        self.beat = self.time * SPEED / 60
        if self.beat > self.next:
            for fan in self.fans:
                fan.hop(6)
            sign = SONG[self.next] if self.next < len(SONG) else "-"
            if sign != "-":
                self.ducks.append(Actor("duck", -50, 200, start=self.next, side=1 if sign == "R" else -1))
            self.next += 1
        for duck in list(self.ducks):
            hops = self.beat - duck.start        # 2.5 means it's in the middle of the third one
            duck.x = 320 + duck.side * 75 * (4 - hops)
            duck.z = 40 * abs(math.sin(math.pi * hops)) + 20 * max(0, hops - 3)
            if hops > 4.4:
                self.bad(duck, "Too late")
                self.leaves(duck)


island(host="host", game=DuckParade, hello=["Have you ever played the drums?"])
