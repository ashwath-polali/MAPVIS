"""Gets the ten small games out of the islands repo, so somebody can pick one on the page Code and read it there.

    python scripts/small.py <the islands repo>

It writes src/finish/code/small.json, and the code and the pictures into public/small. The pictures are the ones of the README there.
"""
import json
import os
import re
import shutil
import sys

from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# from the smallest one to the biggest one, with what somebody does in it
GAMES = (
    ("net-1", "One box, one key", "A box goes down while you hold Space. It's the smallest game there is."),
    ("aim-and-throw", "Aim and throw", "You hold Space, and when you let go something flies."),
    ("find-it", "Find it", "Something is hidden, and you get hints."),
    ("right-order", "The right order", "You remember what comes after what."),
    ("win-a-race", "Win a race", "You race somebody who's always about as fast as you."),
    ("serve-people", "Serve people", "People want something, and they don't wait forever."),
    ("run-and-jump", "Run and jump", "You jump over whatever comes."),
    ("play-a-beat", "Play a beat", "You hit a key at the right moment of a song."),
    ("carry-and-drive", "Carry and drive", "You pick things up and slide around with them."),
    ("deep-net", "The deep net", "You let a net down and pull it up. It's all gray boxes."),
)


def main(repo):
    out, to = [], os.path.join(HERE, "public", "small")
    os.makedirs(to, exist_ok=True)
    for name, title, what in GAMES:
        at = next(d for d in (os.path.join(repo, "games", name), os.path.join(repo, "games", "steps", name)) if os.path.isdir(d))
        with open(os.path.join(at, "island.py"), encoding="utf-8") as f:
            text = f.read()
        shutil.copyfile(os.path.join(at, "island.py"), os.path.join(to, name + ".py"))
        shot = os.path.join(repo, "docs", "screenshots", "games", name + ".png")
        if os.path.exists(shot):
            Image.open(shot).convert("RGB").save(os.path.join(to, name + ".webp"), quality=90)
        # the three things to change are at the top of every one of them
        first = re.search(r"^1\. Easy:\s+(.+?)(?=\n2\.|\n\"\"\")", text, re.M | re.S)
        out.append(dict(name=name, title=title, what=what, lines=len(text.rstrip("\n").split("\n")), **({"first": " ".join(first.group(1).split())} if first else {})))
    with open(os.path.join(HERE, "src", "finish", "code", "small.json"), "w", encoding="utf-8", newline="\n") as f:
        f.write("[\n%s\n]\n" % ",\n".join("  " + json.dumps(g, ensure_ascii=False) for g in out))
    print("%d games, %s" % (len(out), ", ".join("%s %d" % (g["name"], g["lines"]) for g in out)))


if __name__ == "__main__":
    main(sys.argv[1]) if len(sys.argv) == 2 else print(__doc__)
