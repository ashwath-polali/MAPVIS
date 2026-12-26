"""Run and jump. Thor runs by himself, and PIER says what comes along the way.

Three things to change first:
1. Easy:   change PIER, and find out how close together two barrels can be.
2. Medium: G is a golden balloon. It hangs a little higher, and it's worth 50.
3. Hard:   he can jump a second time in the air, but only once until he lands.
"""
from grape import island
from minigame import Actor, Game, people

# b is a barrel, o is a balloon, g is a gull, and each - is a bit of empty pier
PIER = ("----o---o----b----b----bo---o----b----oo---b---b----"
        "ggg-oo----b----gg-oo---b----ggg--b---gg-ooo---b----"
        "gggg-oo---bb----gg-oo---b---bb---ggg-oo-gg-ooo----")
STEP = 70                                        # how long each sign is, in pixels
END = 300 + STEP * len(PIER)
FRIENDS = people(["girl-braids", "boy-hoodie", "girl-curls", "boy-letterman"])


class LooseBarrels(Game):
    title = "Loose barrels"
    how = "Jump over the barrels and get the balloons. Don't jump into a gull."
    controls = [("space", "jump")]
    backs = [("deck", -42, 1, True)]             # the same pier again and again
    bounds = (0, 190, END + 600, 190)
    goals = (100, 270, 450)

    def start(self):
        self.thor = Actor("thor", 100, 190, face="east")
        self.speed = 200
        self.things = []
        for i, sign in enumerate(PIER):
            x = 300 + STEP * i
            if sign == "b":
                self.things.append(Actor("barrel", x, 190, rolls=True, points=0))
            elif sign == "g":
                self.things.append(Actor("gull", x, 190, z=95, flip=True, points=0))
            elif sign == "o":
                self.things.append(Actor("balloon-red", x, 190, z=95, points=10))
        for i, name in enumerate(FRIENDS):
            Actor(name, END + 120 + 50 * i, 182)
        self.follow(self.thor, 180)              # the view goes along with him
        self.show_key("space")

    def play(self):
        yield self.until(lambda: self.thor.x > 300 + STEP * (PIER.index("g") - 7))
        self.banner("Here come the gulls", "Don't jump until they're behind you.", 1.6)
        yield self.until(lambda: self.thor.x > END - 700)
        self.banner("Almost there", "There's a lot of balloons at the end.", 1.2)
        yield self.until(lambda: self.thor.x > END)
        self.cheer()
        self.burst("confetti", self.thor, 40)
        yield 1.2
        self.finish("You made it")

    def press(self, key):
        if key == "space":
            self.thor.jump(80, 0.75)

    def update(self, dt):
        # he runs faster and faster, and after he fell he has to get going again
        self.speed += (self.harder(200, 290) - self.speed) * 2 * dt
        self.thor.x = min(self.thor.x + self.speed * dt, END + 30)
        self.thor.angle *= 0.9
        for thing in list(self.things):
            if thing.picture == "barrel" and thing.x < self.thor.x + 450:
                thing.x -= 40 * dt               # it rolls toward him
            elif thing.picture.startswith("gull"):
                thing.picture = "gull" if self.time % 0.4 < 0.2 else "gull-flap"
            # z is how high up something is. What flies only touches him when he's up there too
            if thing.near(self.thor, 25) and (thing.z > 0) == (self.thor.z > 22):
                self.things.remove(thing)
                if thing.points:
                    self.good(self.thor, thing.points)
                    self.sound("pop")
                    thing.remove()
                else:
                    self.ouch(thing)

    def ouch(self, thing):
        """He falls over, and two of his balloons fly away."""
        self.bad(self.thor, "Ouch", minus=20)
        self.speed = 90
        self.thor.angle = 360
        thing.toss(thing.x + 120, 350, 0.6, 90)
        for i in range(min(2, self.score // 10)):
            Actor("balloon-red", self.thor.x, 190, z=60).glide(self.thor.x + 80 * i, -80, 1.4)


island(host="host", game=LooseBarrels, hello=["Who let go of the barrels?"])
