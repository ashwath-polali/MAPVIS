# MAPVIS

<a href="https://mapvis-csc.vercel.app"><img src=".github/editor.webp" width="100%" alt="An island open in MAPVIS"></a>

MAPVIS is a map maker for pixel art games. You draw an island, get it painted, and then walk around on it in the game.

Try it at [mapvis-csc.vercel.app](https://mapvis-csc.vercel.app).

The CS club at Bonney Lake High School uses it to make the islands in [BLHS Island Explorer](https://blhs-island-explorer.vercel.app), a game about our school.

## How it works

| | |
| --- | --- |
| ![Drawing an island](.github/draw.webp) | ![The painted island](.github/paint.webp) |
| Draw the island. You can make any shape you want, like this whale skeleton. | Get it painted. MAPVIS turns your drawing into pixel art. |
| ![Setting up a minigame](.github/minigame.webp) | ![The island in the game](.github/game.webp) |
| Set up the scene for your minigame. | Play it in the game. |

You can go back and change any step later, and old versions are saved.

## Groups

You can use it by yourself or make a group and invite people with a link. Admins approve each island before it gets painted, since paintings cost money.

## How it is built

React, TypeScript, Node, Postgres and S3. The paintings are made with [PixelLab](https://pixellab.ai).

## License

Made by [Ashwath Polali](https://github.com/ashwath-polali). The code is free to use for anything non-commercial, see [LICENSE](LICENSE). The art isn't included.
