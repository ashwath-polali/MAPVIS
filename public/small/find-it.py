"""Find something. There's a cat under one of the boxes, and every box he looks under says how close it is.

Three things to change first:
1. Easy:   change ROWS and COLUMNS, and see how hard it gets with 28 boxes.
2. Medium: when he looks under a box right next to the cat, it runs to another one.
3. Hard:   hide a dog too. It scares away one of the cats on his head.
"""
import random

from grape import island
from minigame import Actor, Game

ROWS, COLUMNS = 3, 5
SAYS = ["", "Hot", "Warm", "Cold"]               # for a box that is so many boxes away from the cat
COLORS = [None, "#ff8066", "#ffcf66", "#8cc4ff"]


def far(a, b):
    """How many boxes it is from one to the other."""
    return abs(a.row - b.row) + abs(a.column - b.column)


class HideAndSeek(Game):
    title = "Hide and seek"
    how = "There's a cat under one of the boxes. Every box tells you how close it is."
    controls = [("arrows", "walk"), ("space", "look under a box"), ("click", "does both")]
    scene = "arena"
    clock = 45
    goals = (150, 500, 1000)

    def start(self):
        self.thor = self.player(320, 256, speed=260)
        self.boxes = []
        for row in range(ROWS):
            for column in range(COLUMNS):
                box = Actor("box", 130 + 95 * column, 172 + 36 * row, row=row, column=column)
                self.boxes.append(self.spot(box, self.look, reach=34, stand=(0, 10)))
        self.home = self.boxes[ROWS * COLUMNS // 2]          # where the cat is. The first time it's in the middle
        self.forget()
        self.point(self.home)

    def play(self):
        yield self.until(lambda: self.clock < 25)
        self.banner("Now the cat moves around", "Watch which box shakes.", 1.6)
        while True:
            yield self.harder(4, 2)
            self.home = random.choice([box for box in self.boxes if far(box, self.home) == 1])
            self.home.wiggle()
            self.forget()

    def forget(self):
        """The cat is somewhere else, so what the boxes said isn't true any more."""
        self.worth = 50
        for box in self.boxes:
            box.tint = None

    def look(self, box):
        box.hop(24)
        if box is self.home:
            self.found()
            return
        away = min(3, far(box, self.home))
        box.tint = COLORS[away]
        self.float(SAYS[away], box)
        self.sound("drop")
        self.worth = max(0, self.worth - 10)     # the fewer boxes he needs, the more it's worth
        if self.worth == 0:
            self.bad(box, "It got away", minus=30)
            self.hide()

    def found(self):
        cat = Actor("cat", self.home.x, self.home.y)
        self.good(self.home, self.worth)
        self.burst("hearts", self.home, 6)
        self.thor.lift(cat)                      # it sits on his head from now on, on top of the others
        cat.pop()
        self.point()
        self.hide()

    def hide(self):
        self.home = random.choice([box for box in self.boxes if far(box, self.home) > 1])
        self.forget()


island(host="host", game=HideAndSeek, hello=["The cats were all here a minute ago."])
