# MAPVIS

This is where the islands of the [BLHS Island Explorer](https://blhs-island-explorer.vercel.app) get made. That's a game about Bonney Lake High School where every club, class and sport can have an island of its own, and the students of the CS Club build them.

You start with an empty ocean and draw the edge of your island with the mouse. While you draw it turns into land with cliffs and a beach, and after that you put hills, water, paths and houses on it. Every island has one giant thing that you can see from far away, and you can make that yourself too, because MAPVIS turns a line that you draw around something into a real shape with light and shadow. When you like it, the painter paints exactly what you drew.

![An island about calculus with a giant wave on it, on the left the way somebody drew it and on the right after it was painted](.github/calculus.webp)

## From an idea to an island in the game

Every island has two sides, Island and Minigame, and you can go back to each step whenever you want.

Idea asks you five questions before you draw anything, like what the giant thing is and what can go wrong in your game. On Build you draw, and Paint is where the painter gets your drawing together with a few words from you. On Floor and people you walk around on the painting and fix what isn't right, so nobody can walk through a wall, and you put the person who talks to you and the place where the game starts. On the ocean is where you pick its place and ask for the last yes. Then your island comes up out of the water between all the others.

The other side is for the minigame. Scene shows the place, the people and the things of your game, each with the name that your code calls it by. On Code you pick a small game to start from and get your folder. The code is Python and you write it in VS Code, because the real files lie in the [islands repo](https://github.com/BLHS-CS-Club/BLHS-Island-Explorer) and MAPVIS only has a copy to read.

A club has one owner, and the owner or an admin says yes three times: to the idea, before anything gets painted, and before it goes into the game. So a painting never gets paid for by accident, and nothing gets into the game that nobody looked at. If you only want to draw something for yourself, you don't need a club or a yes, only a key of your own for the paintings.

## Start it on your own computer

You need Node 22.18 or a newer one. Then type this in the folder:

```
npm install
npm run seed
npm run dev
```

Open http://localhost:5421 and sign in as `captain` with the password `island-time`. The seed makes a club with a few people who don't exist, so there's something to look at, and all of them have that password. Everything you do is saved in the folder `.mapvis`, and if you want to start over you delete it and type `npm run seed` again.

Nothing gets painted for real on your own computer. You get your drawing back after a few seconds as if it was the painting, so you can try every page without paying for anything.

When the islands repo is in the folder next to this one, the seed brings the finished islands too. `BLHS_ISLANDS` says where it is if it's somewhere else.

`npm run build` and then `npm run app` put the finished program into a folder of its own next to your files, and a double click on `start.cmd` in there starts it at http://localhost:5460. Your islands are in the folder `MAPVIS-data`, and it writes a backup there before every start.

`npm run check` looks for mistakes in the types, and `npm test` runs the tests.

## Put it on the internet

It needs a Postgres database, a storage that works like S3, and somebody who runs Node for you. `vercel.json` has everything for Vercel. The server gets its settings from the environment, and it says which one is missing when it can't start:

- `DATABASE_URL` is the address of the database. If there's a second address for many people at once, that one goes into `DATABASE_POOLED_URL`.
- `MAPVIS_SECRET` locks the painting keys of the clubs. When it gets lost, every owner has to put the key in again.
- `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` are for the storage, and that's where all drawings and paintings are.
- `S3_PREFIX` is a folder in the storage, like `mapvis`. You need it when something else keeps its files in the same storage, and then MAPVIS never touches anything outside of that folder.
- `CRON_SECRET` is a long word that you make up. Vercel asks for a backup every night, and with this word the server knows that it's Vercel.
- `MAPVIS_ORIGINS` is only for when it has more than one address on the internet.

After that you type `npm run server tables` once, and it makes the tables in the empty database. When you worked on your own computer until now, you type `npm run server up <folder>` instead, and everything in that folder goes online. `MAPVIS_SECRET` has to be what's in the file `secret` in there. When it breaks off you type the same thing again, and at the end it counts both sides. The painter also has to see how an island of the game looks, and those pictures belong to the game, so they aren't in this repo. `npm run server` says how they get into the storage, and it helps when somebody forgot a password.

Every night the server writes all the rows into the storage and keeps the last 14 nights, and no picture goes away as long as one of them needs it. `npm run server down` lists them, and `npm run server down <folder>` brings a whole backup down to your computer. The database also never gets full by itself: when it has more than 300 MB, every map only keeps its newest 20 old saves.

If you change the tables, put it into `server/newer.sql`. Every line in there has to work twice. The server looks once when it starts, and when there's something new only one server does it while the others wait. `server/tables.sql` is the first day and stays the way it is.

The paintings come from [PixelLab](https://pixellab.ai) and they cost money. The owner of a club puts a key of PixelLab into Settings and says how much can be painted in a month. The key is locked in the database, and no page ever shows it again.

## Who made it

[Ashwath Polali](https://github.com/ashwath-polali) made MAPVIS for the CS Club at Bonney Lake High School in Washington. You can read the code and use it for anything that doesn't make money, and [LICENSE](LICENSE) has the exact words. That isn't true for the pictures, because they were made with PixelLab and have rules of their own. What you draw in MAPVIS belongs to you.
