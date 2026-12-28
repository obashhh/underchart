# Underchart on X

Three times a day the bot moves its own copy of the world on a few days, picks something one of them wrote, and posts it to @Underchartt with a picture of the place. It uses the game that is on the site.

**Nothing is posted until the repository variable `POSTING` is `on`.** Until then every run is a preview: open the run under **Actions** and download **preview** to see the exact text and picture. Set it to `off` to stop.

- Secrets it needs: `X_API_KEY`, `X_API_SECRET`, `X_ACCESS_TOKEN`, `X_ACCESS_SECRET`. Never put them in a file, a post or a chat.
- To post something of your own, add a text file of up to 280 characters to `x/updates`. A picture with the same name goes with it. This folder is public, so don't leave drafts here.
- Links are blocked because X charges much more for them. Set the variable `ALLOW_LINKS` to `on` to allow them.
- What it has posted is kept on the `x-state` branch. It never replies to anyone.
