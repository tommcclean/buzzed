# Buzzed

Build a quiz, put it on the TV, and turn every phone into a buzzer. At [buzzed.tommcclean.me](https://buzzed.tommcclean.me).

Everyone plays in the same room. Each phone makes its own noise out loud, and the host taps whoever buzzed first, then the answer they gave.

## How it works

- **App:** Next.js and React, exported as a static site. There is no server code.
- **Storage:** quizzes, players, photos, recorded buzzers and the game in progress live in the browser's localStorage. Nothing is uploaded.
- **Playing:** a wrong answer freezes that player out of the question. It ends when someone is right, time runs out, everyone passes or everyone is frozen out. The rules are in `lib/game.ts`.
- **Time to answer:** a tapped player has 10 seconds to answer or they are frozen out. The host can pick 3, 5, 7 or 10 seconds, or no limit, before starting. It stops once their answer is being put in or the answer is on screen.
- **Last player:** when everyone else is frozen out, the last player is picked without buzzing. They can pass.
- **Wrong answers:** they cost nothing, or half the question's points if the host turns that on. Running out of time never costs points.
- **Moving on:** after a right answer the next question starts after 5 seconds. The host can pick 3, 5, 10 or 15 seconds, or turn it off, before starting. The final scores always wait for a tap.
- **Buzzer limit:** each phone can buzz 3 times in any 5 seconds, then shows a countdown until it can buzz again (`lib/limit.ts`).
- **Screens:** the quiz always fits one screen without scrolling, on phones, tablets and TVs, and shrinks long questions to fit.
- **Offline:** it installs as an app and opens without a connection. `scripts/finish.mjs` lists every built file for the service worker.
- **Hosting:** Cloudflare Pages. The DNS for `tommcclean.me` is at Namecheap, and Workers can only use a custom domain whose DNS is on Cloudflare.

## Question types

| Type | How it plays |
|---|---|
| Multiple Choice, True or False, Odd One Out | The host taps the player's answer |
| Put in Order | The host taps the order the player says |
| Closest Number | The host puts in each player's guess, shows the answer, and the nearest scores. Level guesses all score |
| Open Answer, Three Clues | The host decides if it was right |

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
npm run check    # types, tests, build, and checks on the build
npm run preview  # serve the build as Cloudflare does
```

## Deploy

Every push to `main` runs the checks, deploys, and attaches `buzzed.tommcclean.me` to the Pages project if it isn't already (`.github/workflows/deploy.yml`).

It needs two repository secrets:

- `CLOUDFLARE_ACCOUNT_ID`
- `CLOUDFLARE_API_TOKEN`, with the Account, Cloudflare Pages, Edit permission

And one DNS record at Namecheap, added after the first deploy:

| Type | Host | Value |
|---|---|---|
| CNAME | `buzzed` | `buzzed-tommcclean.pages.dev` |

The first deploy's summary shows the exact value.

## Licence

The code is under the [MIT licence](LICENSE). The fonts in `fonts` are under the SIL Open Font License, included beside them.
