"""Draws a list of plans with the island factory of the game. guide.py <factory folder> <plans.json> <where to>"""
import json
import os
import sys

factory, plans, to = sys.argv[1:]
sys.path.insert(0, os.path.join(factory, 'alive'))
from blocks import drawn  # noqa: E402

for i, plan in enumerate(json.load(open(plans, encoding='utf8'))):
    a = drawn(plan).picture()
    with open(os.path.join(to, f'{i}.rgb'), 'wb') as f:
        f.write(a.shape[1].to_bytes(4, 'little') + a.shape[0].to_bytes(4, 'little') + a.tobytes())
