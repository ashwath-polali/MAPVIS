"""Step 1. One box that does the one thing the game is about."""
from grape import island
from minigame import Actor, Game

TOP, BOTTOM = 100, 290                           # how far up and how far down the net goes


class DeepNet(Game):
    title = "The deep net"
    how = "Hold Space to let the net down, and let go to pull it up."
    scene = "stage"
    bounds = (0, TOP, 640, 300)

    def start(self):
        self.net = Actor("net", 320, TOP)

    def update(self, dt):
        if self.held("space"):
            self.net.y = min(self.net.y + 240 * dt, BOTTOM)
        else:
            self.net.y = max(self.net.y - 240 * dt, TOP)


island(host="host", game=DeepNet, hello=["What do you think is down there?"])
