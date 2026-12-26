"""A race against somebody. Thor runs by himself, and he picks the lane he's in.

Three things to change first:
1. Easy:   HOT is how fast a chili makes him. Try 700.
2. Medium: put cheese on the street too. After he eats one, he jumps over the next banana.
3. Hard:   the captain slips on bananas too, and he goes for the chilis like Thor does.
"""
import random

from grape import island
from minigame import Actor, Box, Game, chance, clamp, people

FANS = people(["girl-braids", "boy-hoodie", "girl-curls", "boy-letterman", "girl-headscarf", "boy-red-hair"])
people("track-captain")                          # he's from the school too
LANES = [250, 270, 290]                          # how far down each lane is
END = 8000                                       # how far right the finish line is
HOT = 420


class StreetRace(Game):
    title = "The street race"
    how = "Chilis make you faster, and bananas make you slip."
    controls = [("up down", "change lanes"), ("left right", "sprint at the end")]
    backs = [("market", -42, 1)]                 # the same street again and again
    bounds = (0, 240, END + 700, 294)
    goals = (130, 220, 330)

    def start(self):
        self.captain = Actor("track-captain", 120, 246, face="east")
        self.thor = Actor("thor", 120, 270, face="east")
        self.lane, self.speed, self.foot = 270, 200, None
        self.street = [Actor("chili" if chance(0.55) else "banana", x, random.choice(LANES))
                       for x in range(520, END - 1200, 150)]
        Box(END, 294, 10, 54, "#f8f4e8", layer="floor")
        for i, name in enumerate(FANS):
            Actor(name, END + 60 + 50 * i, 238)
        self.follow(self.thor, 180)              # the view goes along with him
        self.show_key("up")

    def play(self):
        self.captain.race(END + 60, 31, self.thor)         # he always stays close, so it's never over early
        yield self.until(lambda: self.thor.x > END * 0.4)
        self.banner("He's throwing bananas now", None, 1.6)
        while self.thor.x < END - 1500:
            peel = Actor("banana", self.captain.x, 246, z=40)
            peel.toss(self.thor.x + 450, self.lane, 0.7, 60)
            self.street.append(peel)
            yield 2
        self.banner("Now sprint", "Press left and right, one after the other.", 1.6)
        self.show_key("left")
        yield self.until(lambda: self.thor.x > END - 160)
        self.slow(1.6, self.thor)                # everybody holds their breath
        yield self.until(lambda: max(self.thor.x, self.captain.x) > END)
        won = self.thor.x > self.captain.x
        self.score += 100 if won else 0
        self.cheer()
        self.burst("confetti", self.thor, 40)
        yield 1.2
        self.finish("You beat him" if won else "He was a step faster")

    def press(self, key):
        if key in ("up", "down"):
            self.lane = clamp(self.lane + (20 if key == "down" else -20), 250, 290)
        elif key in ("left", "right") and key != self.foot and self.thor.x > END - 1500:
            self.foot = key                      # the other foot is next
            self.speed = min(HOT, self.speed + 45)

    def update(self, dt):
        self.speed += (200 - self.speed) * dt    # it goes back to 200 after a while
        self.thor.x += self.speed * dt
        self.thor.toward(self.thor.x, self.lane, 160 * dt)
        self.thor.angle *= 0.92                  # and he stops spinning
        for thing in [t for t in self.street if t.near(self.thor, 20) and t.z == 0]:
            self.street.remove(thing)
            if thing.picture == "chili":
                self.speed = HOT
                self.good(self.thor)
                self.burst("sparks", self.thor, 12)
                thing.remove()
            else:
                self.speed = 60
                self.thor.angle = 360
                self.bad(self.thor, minus=10)
                thing.toss(thing.x - 80, 350, 0.5, 90)


island(host="host", game=StreetRace, hello=["The track captain says nobody here can beat him."])
