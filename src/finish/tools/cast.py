"""python src/finish/tools/cast.py <the engine's folder> <a folder for the pictures>

The students and the things every island can use, for the Spots page. The two pictures aren't in this repo, because anybody can read it.
They go to the server with  node server/tool.ts show <that folder> , and cast.json says who is where on them.
"""
import json
import os
import sys

from PIL import Image

engine, out = sys.argv[1:3]
at = lambda *p: os.path.join(engine, *p)
read = lambda *p: json.load(open(at(*p), encoding="utf-8"))
WIDE, TALL, ACROSS, BOX = 44, 74, 14, 32


def painted(pic):
    return pic.crop(pic.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox())


students = sorted((n for n in read("src/game/minigame/people.json") if n.startswith(("boy-", "girl-"))), key=lambda n: n.split("-", 1)[::-1])
sheet = Image.new("RGBA", (WIDE * ACROSS, TALL * -(-len(students) // ACROSS)))
for i, name in enumerate(students):
    is_ = read("src/game/minigame/people.json")[name]
    # the first one on their sheet stands still and looks at you
    one = painted(Image.open(at("public/art/people", name + ".png")).convert("RGBA").crop((0, 0, is_["w"], is_["h"])))
    one.thumbnail((WIDE, TALL))
    sheet.paste(one, (i % ACROSS * WIDE + (WIDE - one.width) // 2, (i // ACROSS + 1) * TALL - one.height))
os.makedirs(out, exist_ok=True)
sheet.save(os.path.join(out, "students.webp"), lossless=True, quality=100, method=6)

things, all_ = read("src/game/minigame/things.json"), Image.open(at("public/art/things.png")).convert("RGBA")
row = all_.width // BOX
to = Image.new("RGBA", (BOX * 20, BOX * -(-len(things) // 20)))
for i in range(len(things)):
    to.paste(all_.crop((i % row * BOX, i // row * BOX, i % row * BOX + BOX, i // row * BOX + BOX)), (i % 20 * BOX, i // 20 * BOX))
to.save(os.path.join(out, "things.webp"), lossless=True, quality=100, method=6)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "cast.json"), "w", encoding="utf-8", newline="\n") as f:
    json.dump({"students": students, "things": things}, f)
    f.write("\n")
print(len(students), "students", sheet.size, len(things), "things", to.size)
