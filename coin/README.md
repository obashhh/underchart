# Minds for the people inside the coin

About every five minutes this reads the coin's public price from GeckoTerminal, works out what the world inside it looks like, and lets some of the people take a turn thinking with Claude. Everybody gets a turn about every seven hours. Claude is told only what that person knows, feels and remembers. Each of them also writes a private diary line, reads it back on their next turn, and can change what they believe.

Once they have found the four pieces that matter, one of them sits up alone every few hours and tries to work out what the world is. Nobody scripts the answer. A second Claude marks it strictly, and it only counts if they say that their land is the worth of something strangers keep buying and selling.

Decisions are written about ten minutes ahead to the `coin` branch, so everybody watching sees the same ones. If this stops, the page carries on and they go by their own nature.

- It does nothing without an address in `coin.json` and the secret `ANTHROPIC_API_KEY`.
- It stops asking Claude after `MONTHLY_LIMIT_USD` (a repository variable, 15 if not set).
- Set the variable `MINDS` to `off` to stop it.
- It never buys, sells or connects to a wallet.
