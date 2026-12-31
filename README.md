# Buzzed

Build a quiz, put it on the TV, and turn every phone into a buzzer. At [buzzed.tommcclean.me](https://buzzed.tommcclean.me).

Play in one room, where each phone is just a noisy buzzer and the host taps whoever was first. Or play online, where everyone joins with a code or a QR code, and buzzes and answers on their own screen.

## How it works

- **Site:** Next.js and React, exported as static files on Cloudflare Pages. It installs as an app, and one-room games work offline.
- **Server:** one private Worker (`api/`). Only the site can reach it, through `functions/api`.
- **Online games:** each is a Durable Object (`api/src/room.ts`) that runs the quiz and its clocks. It sleeps between messages, so a quiet room costs nothing. It deletes itself 10 minutes after the scores, an hour after the last tap, or as soon as the host finishes.
- **Fair play:** the server decides who buzzed first and never sends an answer before it is shown (`lib/look.ts`).
- **No sign-up:** the server gives each browser a random ID in a cookie that page scripts can't read. Only its hash is stored.
- **Quizzes:** kept in the browser, with a copy in D1 under that ID. The copy goes after six months without a visit.
- **Photos:** kept in the browser. Joining an online game puts yours in R2 until that game ends.
- **AI quizzes:** Workers AI, up to 10 a day each and 60 a day in all. They open in the editor.
- **Playing:** a wrong answer freezes that player out of the question. It ends when someone is right, time runs out, everyone passes or everyone is frozen out. The rules are in `lib/game.ts`.
- **Time to answer:** a tapped player has 10 seconds to answer or they are frozen out. The host can pick 3, 5, 7 or 10 seconds, or no limit, before starting. It stops once their answer is being put in or the answer is on screen.
- **Last player:** when everyone else is frozen out, the last player is picked without buzzing. They can pass.
- **Wrong answers:** they cost nothing unless the host picks a penalty in Quiz Settings: half, all or double the question's points, half to everyone else, a halved score, or back to zero. Running out of time never costs points.
- **Moving on:** after a right answer the next question starts after 5 seconds. The host can pick 3, 5, 10 or 15 seconds, or turn it off, before starting. The final scores always wait for a tap.
- **Pausing:** the host's pause button stops every clock, including the one that moves on, until they resume or tap Next Question.
- **Background music:** the big screen plays a tune that suits each category, such as birdsong for nature. The host can choose another, change the volume or mute it, before starting or from the menu. It drops while somebody answers and stops while paused. Every tune is made in the browser from the notes in `lib/music.ts`, so nothing is downloaded.
- **Coming back:** the home page leads back into an unfinished game. From another browser, the code offers the places nobody is using, so a player keeps their score.
- **Buzzer limit:** each phone can buzz 3 times in any 5 seconds, then shows a countdown until it can buzz again (`lib/limit.ts`).
- **Screens:** the quiz always fits one screen without scrolling, on phones, tablets and TVs, and shrinks long questions to fit.
- **Hosting:** the DNS for `tommcclean.me` is at Namecheap, and Workers can only use a custom domain whose DNS is on Cloudflare.

## Question types

| Type | How it plays |
|---|---|
| Multiple Choice, True or False, Odd One Out | The host taps the player's answer. Online, the player taps it |
| Put in Order | The host taps the order the player says |
| Closest Number | The host puts in each player's guess, shows the answer, and the nearest scores. Level guesses all score |
| Open Answer, Three Clues | The host decides if it was right. Online, the player types it, and a match scores by itself |

Each question has its own points and countdown.

## Quizzes as CSV

```csv
category,type,question,answer,wrong answers,points,seconds
Geography,Multiple Choice,What is the capital of Australia?,Canberra,Sydney | Melbourne | Perth,10,15
Geography,Put in Order,Furthest north first,Oslo | London | Rome | Madrid,,20,40
```

- `|` separates wrong answers, things to put in order, and clues.
- `seconds` is the countdown, and `0` turns it off.
- An optional `colour` column sets the category's background.

The Import page has a sample file with every type, and a prompt for getting an AI to write one. Built-in quizzes are in `public/quizzes`, grouped into themes. To add one, put the file there and list it in `lib/samples.ts`; a test checks it is complete.

## Run it locally

Needs Node 22.18 or later.

```bash
npm install
npm run dev      # work on it
npm run check    # types, tests, a full online game on a local server, build, and checks on the build
npm run preview  # serve the build as Cloudflare does
```

To test online games under strain, the **Try the Live Site** workflow plays several at once on the real site, with players dropping out.

## Deploy

Every push to `main` runs the checks, deploys, and attaches `buzzed.tommcclean.me` to the Pages project if it isn't already (`.github/workflows/deploy.yml`).

It needs two repository secrets:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`, with these Account permissions, all set to Edit:
  - **Cloudflare Pages**, for the site
  - **Workers Scripts**, **D1** and **Workers R2 Storage**, for online games, saved quizzes and AI

R2 also has to be turned on once in the Cloudflare dashboard. `scripts/api.mjs` creates everything else. If it can't, the site still deploys with online games turned off.

And one DNS record at Namecheap, added after the first deploy:

| Type | Host | Value |
|---|---|---|
| CNAME | `buzzed` | `buzzed-tommcclean.pages.dev` |

The first deploy's summary shows the exact value.

## Licence

The code is under the [MIT licence](LICENSE). The fonts in `fonts` are under the SIL Open Font License, included beside them.
