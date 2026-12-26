"""takes the drawings of Thor out of the game, for walking around in here: python scripts/thor.py <the folder of the game>

every row is a direction. first he stands, then five drawings that make a walk together with the first one, and then the eight of a run
"""
import json, os, sys
from PIL import Image

game, W, H = sys.argv[1], 72, 78
MOVES = json.load(open(os.path.join(game, 'src/game/thorMoves.json'), encoding='utf8'))
sheet = Image.open(os.path.join(game, 'public/art/characters/thor/moves/plain.webp')).convert('RGBA')
WAYS = ('east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east')


def at(gait, way, beat):
    """the drawing for how far through a stride he is: 0 is his left foot landing and 0.5 is his right"""
    left, right = MOVES['steps']['plain'][gait][way]
    half = beat % 1 * 2
    return MOVES[gait] + (int(half * left) if half < 1 else left + int((half - 1) * right))


out = Image.new('RGBA', (W * 14, H * 8))
for r, way in enumerate(WAYS):
    row = MOVES['dirs'].index(way)
    # his feet are next to each other when he stands, so that's the middle of a step
    cols = [0] + [at('walk', way, .25 + k / 6) for k in range(1, 6)] + [at('run', way, k / 8) for k in range(8)]
    for c, col in enumerate(cols):
        x, y = col * MOVES['w'] + (MOVES['w'] - W) // 2, row * MOVES['h'] + MOVES['ground'] - 74
        out.paste(sheet.crop((x, y, x + W, y + H)), (c * W, r * H))
# he's drawn four times smaller than this, so nobody sees that some of his colors are gone
out.quantize(255, method=Image.Quantize.FASTOCTREE).save(os.path.join(os.path.dirname(__file__), '..', 'public', 'thor.png'), optimize=True)
