# Dinner Planner

Tell it how many dinners you want and what you like, and it suggests that many, each with a link to a search on NYT Cooking. You can swap any single dinner for another.

**[Try the demo](https://meal-planner-sigma-vert.vercel.app/apps/meal-planner)**. It needs no key and no account.

This is an unofficial concept. It is not affiliated with The New York Times.

![The demo with choices ticked and four dinners planned](docs/demo.png)

There are two versions of the same page:

| | Demo | Real |
|---|---|---|
| Preferences | Choices to tick | Free text |
| Suggestions | About 25 saved sample meals | OpenAI |
| Needs | Nothing | Your own OpenAI API key |
| Runs as | A static site | A local Express server |

Both need [Node.js](https://nodejs.org) 22.12 or later. Install the packages first:

```sh
npm install
```

## Run the demo

```sh
npm run dev:demo
```

Open <http://localhost:5173/apps/meal-planner/>.

Instead of writing what you like, you choose diets, foods to avoid, cuisines and a time limit. No suggested meal breaks a diet or contains a food you avoid. The cuisines you choose come first. If too few meals fit the time limit, slower ones fill the plan, and the page says so.

The choices are checked against the saved meals, but each link is a search, and the recipes it finds can differ. If you have an allergy, check each recipe.

## Run the real version

1. Create a file named `.env` in this folder, with your key:

   ```
   OPENAI_API_KEY=your-key
   ```

2. Start the app:

   ```sh
   npm run dev
   ```

3. Open <http://localhost:5001>.

Each plan or swap makes one OpenAI request, or two if the first fails. Your account pays for them. The server prints the model and token counts of each request, and never your preferences or key. It accepts connections from your own computer only, because it has no login. Git ignores `.env`.

To run the built version instead, run `npm run build` before `npm start`. Do this again after `npm run build:demo`, because both builds write to `dist/public`.

### Settings

Set these in `.env` or in your shell. The shell wins.

| Setting | Default | What it does |
|---|---|---|
| `OPENAI_API_KEY` | none | Your OpenAI key. Without it the app starts, but planning shows an error. |
| `OPENAI_MODEL` | `gpt-6-luna` | The model to use. It must support structured outputs and reasoning effort. |
| `PORT` | `5001` | The port of the local server. |

## Tests

No test needs a key. The browser tests need Google Chrome, and each part tests the build made just before it.

```sh
npm run check
npm test
npm run build && npm run test:e2e -- --project=real
npm run build:demo && npm run test:e2e -- --project=demo
```

## Deploy the demo

`vercel.json` holds the Vercel settings: it runs `npm run build:demo` and serves `dist/public`. The project needs no environment variables.

The demo works at the project's own address and at `/apps/meal-planner`. To serve it from another site, add this rewrite there, with the project's production address:

```js
{ source: "/apps/meal-planner/:path*", destination: "https://<project>.vercel.app/:path*" }
```

## How it works

- `shared/schema.ts`: the request and response. The demo takes choices in place of the preferences text
- `server/meal-planner.ts`: the prompt, the OpenAI call and the checks on its reply
- `client/src/demo/`: the choices, the sample meals and the rules that match them
- `client/src/pages/dinner-planner.tsx`: the page

The first version planned dinners through an n8n workflow. It is kept at the git tag `n8n-version`.

## Security check, December 2026

- **Packages:** `npm audit`, which covers the development packages too, went from 34 known vulnerabilities to 0.
- **Built files:** a search of both builds for secrets (OpenAI keys, the key setting and the addresses of the AI services it has used) found none.

Nothing else was checked. CI repeats the search of the built files on every pull request, but not the audit.
