"""Where the landmarks modelled by hand (src/art/Skyline.ts) stand on each course.

  cd <ref>; python3 marks.py ../game_route.json <repo>/src/art/skyline.json

Each is given by its middle (metres east and north of OSGB 324000 672000), the way its long side
runs (degrees anticlockwise from east) and how much room to keep clear of ordinary houses.
"""
import json
import sys

import numpy as np

from warp import Warp

#        east  north  angle clear courses
MARKS = {
    'hub': (1462, 1508, 20, 30, 'both'),
    'assembly': (1477, 1552, 21, 22, 'both'),
    'newCollege': (1461, 1590, 18, 40, 'both'),
    'bank': (1598, 1666, 9, 30, 'both'),
    'ramsay': (1383, 1558, 12, 34, 'both'),
    'stGiles': (1730, 1579, 7, 36, 'diversion'),
    'nelson': (2256, 2113, 0, 12, 'both'),
    'national': (2305, 2155, 89, 20, 'both'),
    'observatory': (2201, 2183, 0, 14, 'both'),
    'cityDome': (2226, 2196, 0, 12, 'both'),
    'playfair': (2230, 2162, 0, 6, 'both'),
    'observatoryHouse': (2164, 2165, 7, 10, 'both'),
    'dugald': (2141, 2132, 0, 8, 'both'),
    'burns': (2521, 2006, 27, 8, 'both'),
    'royalHigh': (2401, 2031, 14, 45, 'both'),
    'governor': (2091, 1983, 172, 14, 'both'),
    'stCuthbert': (841, 1610, 33, 30, 'both'),
    'stJohn': (756, 1657, 17, 24, 'both'),
    'stMary': (143, 1507, 38, 42, 'both'),
    'waverley': (1878, 1876, 14, 0, 'both'),
    'balmoral': (1821, 1950, 105, 32, 'royalmile'),
    'scott': (1586, 1902, 17, 14, 'royalmile'),
    'academy': (1395, 1830, 105, 36, 'royalmile'),
    'gallery': (1436, 1740, 105, 34, 'royalmile'),
}

# built with the street (src/city/Hub.ts), or hidden by it: the ground's kept clear and that's all
BUILT = {'hub', 'assembly'}

# where the squeezed-up map would put one inside a street, stand it at the end instead
# (Waverley goes back a bit from the Balmoral, which is drawn bigger than the map there is)
MOVE = {('diversion', 'bank'): (121, 63), ('royalmile', 'bank'): (128, 70), ('diversion', 'waverley'): (214, 74)}

# ground built on by the street itself (src/city): z and x, from and to, in the game
PLOTS = {'diversion': [(150, 203, 96, 140), (-190, -168, 104, 122), (-228, -180, 60, 122)], 'royalmile': []}


def main(route, out):
    res = {}
    for course in ('royalmile', 'diversion'):
        w = Warp(course, route, 'route.json')
        w.grid({'royalmile': -460.0, 'diversion': -520.0}[course], {'royalmile': -760.0, 'diversion': -420.0}[course], 513, 513, 3.0)
        r = np.array([(e + 324000, n + 672000) for e, n, *_ in MARKS.values()], float)
        # which way its long side runs once the map's been bent, and how much it's shrunk by there
        a = np.radians([m[2] for m in MARKS.values()])
        d = np.stack([np.cos(a), np.sin(a)], -1) * 15
        g = w.to_game(r)[0]
        p, q = w.to_game(r - d)[0], w.to_game(r + d)[0]
        o = np.stack([-d[:, 1], d[:, 0]], -1)
        p2, q2 = w.to_game(r - o)[0], w.to_game(r + o)[0]
        along, across = np.hypot(*(q - p).T) / 30, np.hypot(*(q2 - p2).T) / 30
        turn = np.arctan2(*(q - p).T[::-1])
        res[course] = {n: [round(float(v), 3) for v in (g[i, 0], g[i, 1], turn[i], np.clip(np.sqrt(along[i] * across[i]), .42, .56))]
                       for i, (n, m) in enumerate(MARKS.items()) if m[4] in ('both', course) and n not in BUILT}
        for n, v in res[course].items():
            v[:2] = MOVE.get((course, n), v[:2])
            print(course, n, v)
    with open(out, 'w') as f:
        f.write('{\n' + ',\n'.join(f'  "{c}": {{\n' + ',\n'.join(f'    "{n}": {json.dumps(v)}' for n, v in t.items()) + '\n  }' for c, t in res.items()) + '\n}\n')


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
