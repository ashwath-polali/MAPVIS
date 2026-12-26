"""Carry and drive. Thor slides over the ice with pizza on his head, and the more he carries, the slower he gets.

Three things to change first:
1. Easy:   MOST is how many he can carry, and PIZZAS is how many lie on the ice. Try 8 and 10.
2. Medium: put a chili on the ice now and then. It makes him twice as fast for three seconds.
3. Hard:   a pizza gets cold after ten seconds on his head. It turns blue, and he gets no points for it.
"""
import random

from grape import island
from minigame import Actor, Game, people

FRIENDS = people(["girl-curls", "boy-red-hair", "girl-headscarf", "boy-letterman"])
PIZZAS = 5
MOST = 4


class PizzaOnIce(Game):
    title = "Pizza on ice"
    how = "Bring pizza to whoever is asking for it. Four at once is worth the most."
    controls = [("arrows", "slide"), ("hold click", "slide there")]
    scene = "arena-4"
    clock = 45
    goals = (200, 500, 900)

    def start(self):
        self.thor = self.player(320, 210, drives=True)
        corners = [(530, 172), (110, 172), (530, 250), (110, 250)]
        self.friends = [Actor(name, x, y) for name, (x, y) in zip(FRIENDS, corners)]
        self.balls = [Actor("ball", -60, y, rolls=True) for y in (180, 240)]
        self.pizzas = []                         # the ones on the ice
        for i in range(PIZZAS):
            self.new_pizza()
        self.worth = 5
        self.hungry = None
        self.gets_hungry()

    def new_pizza(self):
        self.pizzas.append(Actor("pizza", random.randint(170, 470), random.randint(170, 250)))

    def gets_hungry(self):
        """Somebody else wants pizza now, and you see it in their speech bubble."""
        self.hungry = random.choice([f for f in self.friends if f is not self.hungry])
        self.hungry.say(None, None, "pizza")

    def play(self):
        yield self.until(lambda: self.clock < 33)
        self.banner("Watch out for the ball", "If it hits you, you drop everything.", 1.6)
        self.run(self.back_and_forth(self.balls[0]))
        yield self.until(lambda: self.clock < 12)
        self.banner("Twelve seconds left", "Pizza is worth double now.", 1.6)
        self.worth = 10
        self.run(self.back_and_forth(self.balls[1]))

    def back_and_forth(self, ball):
        while True:
            yield ball.glide(700 if ball.x < 320 else -60, random.randint(170, 250), self.harder(4, 2.5))
            yield 1

    def update(self, dt):
        load = len(self.thor.carrying)
        self.thor.speed = 290 - 20 * load
        self.thor.slide = 0.3 + 0.1 * load       # how many seconds he slides before he goes the other way
        self.thor.angle *= 0.9
        for pizza in list(self.pizzas):
            # z is how high up it is, so he can't get one that's still flying, and not while he spins
            if pizza.near(self.thor, 30) and pizza.z == 0 and self.thor.angle < 10 and len(self.thor.carrying) < MOST:
                self.pizzas.remove(pizza)
                self.thor.lift(pizza)
                self.sound("pick")
        if load and any(ball.near(self.thor, 22) for ball in self.balls):
            self.fall()
        elif load and self.thor.near(self.hungry, 42):
            self.deliver(load)

    def deliver(self, load):
        self.good(self.hungry, self.worth * load * load)   # so two at once get him four times as much as one
        for i, pizza in enumerate(self.thor.drop()):
            self.after(0.1 * i, pizza.fly_into, self.hungry)
            self.new_pizza()
        self.hungry.hush()
        self.gets_hungry()

    def fall(self):
        """He spins, and everything on his head flies off. He can pick it up again."""
        self.bad(self.thor)
        self.shake()
        self.thor.angle = 720
        for pizza in self.thor.drop():
            pizza.toss(random.randint(100, 540), random.randint(170, 250), 0.8, 90)
            self.pizzas.append(pizza)


island(host="host", game=PizzaOnIce, hello=["I'm not going out there again. It's so slippery."])
