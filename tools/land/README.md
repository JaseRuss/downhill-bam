# The lie of the land

These scripts turn map and laser-scan data into the files in `public/land`. The game doesn't need them; you'd only run them after changing a street in `src/world/StreetMap.ts`, or the houses and hills will no longer meet it.

## What they need

Python 3 with numpy, scipy, shapely, pyarrow and Pillow, and a reference folder (not in the repository, it's too big) holding:

| File | What it is | Where from |
| --- | --- | --- |
| `dtm1m.npy`, `dsm1m.npy`, `dtm2m.npy` | Heights of the ground (`dtm`) and of whatever stands on it (`dsm`), every 1 or 2 m, OSGB grid | Scottish Public Sector LiDAR, Open Government Licence v3 |
| `far60.npy` | Coarse heights for miles around | Mapzen / AWS terrain tiles |
| `bld.pkl`, `roads.pkl` | Building footprints and roads | Overture Maps (OpenStreetMap, ODbL) |
| `ov_land_use`, `ov_land`, `ov_water`, `ov_segment` (`.parquet`) | Parks, woods, water, paths and railways | Overture Maps |
| `route.json` | The real streets the courses follow | Overture Maps |

`game_route.json` is where the game thinks its streets are: the centre line of each course, taken from the running game.

## Running them

In this order, from the reference folder:

```bash
export PYTHONPATH=/path/to/downhill-bam/tools/land
python3 $PYTHONPATH/land.py . ../game_route.json ../downhill-bam/public/land
python3 $PYTHONPATH/marks.py ../game_route.json ../downhill-bam/src/art/skyline.json
python3 $PYTHONPATH/far.py . ../game_route.json ../downhill-bam/public/land
```

- `warp.py` works out the bend between the real city and the game's shortened one, from the junctions they share.
- `land.py` writes `<course>.land` (ground, parks, paths, trees) and `<course>_cover.webp`.
- `marks.py` says where the landmarks modelled by hand stand, and how much room to keep clear of ordinary houses.
- `far.py` writes `<course>.far`: every other building, its walls and roof worked out from the scan.
