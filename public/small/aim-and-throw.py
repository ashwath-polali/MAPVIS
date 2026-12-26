"""Aim and throw. The longer you hold Space, the further the fish goes.

Three things to change first:
1. Easy:   SHOWS is how much of the throw you see before you let go. Try 1, and then 0.2.
2. Medium: make a cat that's further away worth more. cat.x is how far right it is.
3. Hard:   sometimes he gets a pineapple. It only flies half as far, and cats don't eat it.
"""
import random

from grape import island
from minigame import Actor, Game

SHOWS = 0.6
PLACES = [210, 280, 350, 420, 490, 560]          # where a cat can sit


class HungryCats(Game):
    title = "Hungry cats"
    how = "Throw the fish to the cats. The longer you hold, the further it goes."
    controls = [("hold space", "and let go to throw"), ("hold click", "does the same")]
    scene = "deck-dusk"
    clock = 40
    goals = (50, 140, 300)

    def start(self):
        self.thor = Actor("thor", 60, 190, face="east")
        self.gull = Actor("gull", 700, 190, z=90, flip=True)
        self.cats = [Actor("cat", x, 192) for x in (280, 420, 490)]
        self.worth = 10
        self.show_key("space")

    def play(self):
        self.run(self.later())
        while True:
            self.fish = Actor("fish", 88, 190, z=30, taken=False)
            power = yield self.power(self.thor, 1.6)       # waits until he lets go, and power is from 0 to 1
            self.thor.play("throw")                        # what that looks like is in paint.txt
            yield self.fish.glide(34, 190, 0.2)            # it goes back with his arm first
            self.sound("whoosh")
            yield self.fish.toss(self.lands(power), 192, 0.7, 110)
            if not self.fish.taken:
                self.comes_down(self.fish)
            yield 0.15

    def later(self):
        """What's new after a while, so it doesn't stay the same for 40 seconds."""
        yield self.until(lambda: self.clock < 27)
        self.banner("Watch out for the gull", "It takes any fish that gets close to it.", 1.6)
        while self.clock > 11:
            self.gull.x = 700
            yield self.gull.glide(-60, 190, 4)
        self.worth = 20
        self.banner("Ten seconds left", "Every fish is worth double now.", 1.6)

    def lands(self, power):
        """How far right the fish comes down."""
        return 120 + 490 * power

    def comes_down(self, fish):
        cat = min(self.cats, key=lambda one: abs(one.x - fish.x))      # the one that's closest to it
        if abs(cat.x - fish.x) < 26:
            fish.remove()
            self.good(cat, self.worth)
            self.burst("hearts", cat, 4)
            # it jumps to a place where no other cat is, so he has to aim again
            free = [x for x in PLACES if x not in [c.x for c in self.cats]]
            cat.toss(random.choice(free), 192, 0.8, 60)
        else:
            self.bad(self.thor, "Too far" if fish.x > cat.x else "Too short")
            fish.toss(fish.x + 20, 350, 0.5, 30) # it falls into the water

    def update(self, dt):
        if self.thor.bar is not None:            # he's holding Space right now
            self.aim(self.fish, self.lands(self.thor.bar), 192, 110, part=SHOWS)
        self.gull.picture = "gull" if int(self.time * 6) % 2 else "gull-flap"
        close = self.fish.near(self.gull, 30) and abs(self.fish.z - self.gull.z) < 26
        if close and not self.fish.taken:
            self.fish.taken = True
            self.fish.fly_into(self.gull, 0.1, 0)
            self.bad(self.gull, "The gull got it")


island(host="host", game=HungryCats, hello=["The cats know exactly what time it is."])
