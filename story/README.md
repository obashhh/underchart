# The shared world

One world that every visitor watches at the same moment, at `/world/`.

- Every three hours GitHub runs `story.mjs`. It writes the story up to 23 hours ahead, so a late run is never noticed.
- **The ground** moves with the real hourly price of SOL, one day behind and magnified until it swings like a memecoin: a 0.7% hour for SOL is about 25% for them.
- **Claude decides** what about nine people do in each of their days. Everyone else goes by the rules in the game.
- The result is saved on the `story` branch. Browsers play it back, one of their days per hour.

It does nothing, and costs nothing, until `ANTHROPIC_API_KEY` is set as a secret in this repository.

| Setting | Where | Default |
|---|---|---|
| `ANTHROPIC_API_KEY` | Settings, Secrets and variables, Actions, Secrets | not set: switched off |
| `MONTHLY_LIMIT_USD` | same page, Variables | 5 |

To stop it, delete the secret. The page then says the shared world is not running once the written hours run out.

Never put the key in a file, a commit or an issue. This repository is public.
