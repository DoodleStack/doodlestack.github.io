# DoodleStack pages

Static site served by GitHub Pages. Each app lives in its own folder.

## Apps

- Tinker Trail, a learning game for active kids: https://doodlestack.github.io/tinker-trail/
- Urdu Trail, learning Urdu: https://doodlestack.github.io/tinker-trail/urdu/
- Nazra, reading the Quran: https://doodlestack.github.io/tinker-trail/nazra/
- TAPE, the family music player: https://doodlestack.github.io/tape/
- Plan to 3D, open a house plan and walk through it: https://doodlestack.github.io/plan-to-3d/
- Bead sorter, bead designs for a home-made sorting machine: https://doodlestack.github.io/bead-sorter/

## Folders

- `tinker-trail/` is the built output of [DoodleStack/tinker-trail](https://github.com/DoodleStack/tinker-trail) (`npm run build`, then copy `dist/` here).
- `bounce-lab/` redirects to `tinker-trail/` (the app's earlier name).
- `tape/` is a copy of `web/player/` from [DoodleStack/TAPE](https://github.com/DoodleStack/TAPE), made by its `python tools/publish_pages.py <this checkout>`. Do not edit it here. `tape/config.json` belongs to this site and is kept by that tool.
- `plan-to-3d/` is one built file, made by the plan-to-3D tool's `npm run build`. Do not edit it here.
- `bead-sorter/` is the built tablet app of the bead sorter (`standalone/tablet-app/` in its own repository, made by `node build.js`). Do not edit it here. `program.json` and the ZIP beside it are the newest program of the machine, which loads it from here (`python source/publish.py <this checkout>`, which also looks for secrets). `bead-sorter/config.json` belongs to this site: it holds the Google client ID, which is public by nature. No secret and no data of any user belongs here.
