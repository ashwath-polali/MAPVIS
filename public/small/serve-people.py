"""People come and want something. They lost it, and they only say what it's like.

Three things to change first:
1. Easy:   put your own things into LOST. docs/pictures.png shows every picture there is.
2. Medium: some people are in a hurry. They only wait half as long, and they're worth double.
3. Hard:   some people lost two things, and they stay until they have both.
"""
import random

from grape import island
from minigame import Actor, Game, people, shuffled

PEOPLE = people(["girl-braids", "boy-hoodie", "girl-curls", "boy-letterman", "girl-headscarf", "boy-red-hair"])
LOST = {                                         # each picture, and what somebody says who lost it
    "ball": "It's yellow and it bounces.",
    "crutches": "I can't really walk without them.",
    "drum": "I hit it with two sticks.",
    "duck": "My brother needs it for the bathtub.",
    "megaphone": "Our coach yells into it.",
    "notebook": "All my homework is in there.",
    "plane": "I folded it in math.",
    "straw-hat": "I wear it when it's sunny.",
}


class LostAndFound(Game):
    title = "Lost and found"
    how = "They tell you what they lost, and you give it back to them."
    controls = [("arrows", "walk"), ("space", "give it back"), ("click", "does both")]
    scene = "market"
    windows = [(27, -42, 587, 208)]              # they're behind the counter and between the two posts
    clock = 45
    goals = (50, 200, 420)

    def start(self):
        self.player(320, 256, speed=300)
        self.line = shuffled(PEOPLE)             # who comes next, so nobody is there twice
        self.things = []
        for x in range(110, 540, 84):
            self.new_thing(x)

    def new_thing(self, x):
        name = random.choice([n for n in LOST if n not in [t.picture for t in self.things]])
        thing = self.spot(Actor(name, x, 190, owner=None), self.give, stand=(0, 66))
        thing.pop()
        self.things.append(thing)

    def play(self):
        for x in (320, 130, 510):
            self.run(self.people_at(x))
            yield self.until(lambda: self.score, 6)        # the first one comes alone, so he finds out how it works
        yield self.until(lambda: self.clock < 27)
        self.banner("Now there's a dog", "It sits on things, so remember what's under it.", 1.6)
        dog = Actor("dog", 680, 194)
        while self.clock > 11:
            yield dog.toss(random.choice(self.things).x, 194, 0.7, 70)
            yield 2.5                            # it sits there for a while, and then it wants to sit on something else
        self.banner("Ten seconds left", "Everything is worth double now.", 1.6)

    def people_at(self, x):
        """One place at the counter. Somebody comes, waits and goes, and then the next one does."""
        away = -40 if x < 320 else 680
        while True:
            who = Actor(self.line.pop(0), away, 186, layer="behind")
            yield who.glide(x, 186, 0.8)
            thing = random.choice([t for t in self.things if not t.owner])
            thing.owner = who
            who.say(LOST[thing.picture], None, big=True)
            self.point(None if self.score else thing)      # an arrow shows him the first one
            served = yield who.waits(self.harder(18, 10))  # they get less and less patient
            if not served:
                self.bad(who, "Never mind")
                thing.owner = None
            yield who.glide(away, 186, 0.8)
            who.remove()
            self.line.append(who.picture)

    def give(self, thing):
        if thing.owner:
            thing.owner.bar = None               # so they stop waiting
            self.good(thing.owner, 10 if self.clock > 11 else 20)
            thing.fly_into(thing.owner)
            self.things.remove(thing)
            self.after(0.5, self.new_thing, thing.x)
        else:
            self.bad(thing, "Nobody asked for that", minus=15)


island(host="host", game=LostAndFound, hello=["People really lose everything here."])
