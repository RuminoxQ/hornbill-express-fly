# Hornbill Express

Fly kuih across Kuching before the river rises. A browser game made for event booths: it runs on PCs, laptops, tablets and phones, with touch, keyboard or a controller.

## Play

Steer with a finger, WASD or the arrow keys, or a controller's left stick. Drop kuih on the glowing rings. Each delivery pushes the river down, and flying low doubles your tips.

Keys and controller buttons can be changed under Settings, Change keys and buttons.

## Run it locally

    python tools/serve.py

## Deploy

Every push to `main` builds and deploys to GitHub Pages (Settings, Pages, Source: GitHub Actions). `python tools/build.py` makes the same site in `dist/`.

## At a booth

Hold the top-left corner for 5 seconds, or press Ctrl + Shift + O, and enter the staff PIN. Change the default PIN, 1234, before the event. `display.html` is the big-screen leaderboard; open it in the same browser as the game.

Scores stay on the device and are deleted after 7 days.

© 2026 Kiu Kwan Tai. All rights reserved. See LICENSE.
