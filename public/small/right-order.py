"""Put things in the right order. Somebody orders a sandwich, and he builds it from the bottom up.

Three things to change first:
1. Easy:   PARTS says which key is what. Put an egg on there instead of the meat, or a fish.
2. Medium: every third person doesn't want cheese, so he has to leave it out when it's on the board.
3. Hard:   he builds two sandwiches at once for two people, and space goes from one to the other.
"""
import math
import random

from grape import island
from minigame import Actor, Box, Game, Key, people

KEYS = ["left", "up", "down", "right"]
PARTS = {"left": "tomato", "up": "cheese", "down": "bread", "right": "meat"}
PEOPLE = people(["girl-braids", "boy-hoodie", "girl-curls", "boy-letterman", "girl-headscarf", "boy-red-hair"])


class TallSandwich(Game):
    title = "The tallest sandwich"
    how = "Build the sandwich that's on the board, from the bottom up."
    controls = [("arrows", "put that on top")]
    scene = "market-2"
    windows = [(27, -42, 587, 208)]              # they're behind the counter and between the two posts
    clock = 45
    goals = (100, 500, 1200)

    def start(self):
        Box(500, 164, 46, 158, "#14212b", line="#c9a86a")    # the board with the order on it
        for i, key in enumerate(KEYS):
            Actor(PARTS[key], 200 + 80 * i, 262)
            Key(key, 200 + 80 * i, 290)
        self.thor = Actor("thor", 320, 256, face="north")
        self.order, self.sandwich, self.shown = [], [], []

    def play(self):
        for n, tall in enumerate((3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8)):
            if n == 4:
                self.call("The board goes empty now, so remember what was on it.")
            who = Actor(PEOPLE[n % len(PEOPLE)], 680, 186, layer="behind")
            yield who.glide(420, 186, 0.5)
            # there's bread at the bottom and at the top, and in between is whatever they like
            self.order = ["bread"] + [random.choice(["tomato", "cheese", "meat"]) for i in range(tall - 2)] + ["bread"]
            self.show_order()
            if tall > 4:
                for part in self.shown:
                    self.after(0.5 * tall, part.remove)
            yield self.until(lambda: len(self.sandwich) == tall)
            self.good(who, 10 * tall)
            who.hop()
            for part in self.sandwich + self.shown:
                part.fly_into(who, 0.5)
            self.order, self.sandwich = [], []
            yield 0.6
            who.glide(-40, 186, 1)

    def update(self, dt):
        for i, part in enumerate(self.sandwich):         # the taller it is, the more it sways
            part.x = 320 + 0.3 * i * i * math.sin(3 * self.time)

    def show_order(self):
        for part in self.shown:
            part.remove()
        self.shown = [Actor(name, 500, 160 - 18 * i, layer="air") for i, name in enumerate(self.order)]

    def press(self, key):
        tall = len(self.sandwich)
        if key in PARTS and tall < len(self.order):
            part = Actor(PARTS[key], 320, 262)
            part.toss(320, 190, 0.2, 60, z=12 * tall)
            self.sandwich.append(part)
            self.thor.hop(8)
            self.sound("drop")
            if part.picture != self.order[tall]:
                self.falls_over()

    def falls_over(self):
        self.bad(self.sandwich[-1], "Wrong one", minus=10)
        for part in self.sandwich:
            part.toss(random.randint(150, 500), 350, 0.7, 80)
        self.sandwich = []
        self.show_order()                        # and he gets to see it once more


island(host="host", game=TallSandwich, hello=["Nobody here wants a normal sandwich."])
