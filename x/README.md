# Underchart on X

Once an hour around launch, and three times a day after that, the bot moves its own copy of the world on a few days, picks something one of them wrote, and posts it to @Underchartt. It uses the game that is on the site.

**Nothing is posted until the repository variable `POSTING` is `on`.** Until then every run is a preview: open the run under **Actions** and download **preview** to see the exact text. Set it to `off` to stop. While a file called `PAUSED` is in this folder, nothing is posted either.

- Secrets it needs: `X_CLIENT_ID`, `X_CLIENT_SECRET` and `X_REFRESH_TOKEN`. Never put them in a file, a post or a chat.
- X replaces the refresh token on every sign-in. The new one is encrypted with the client secret and kept on the `x-state` branch. If signing in ever fails, generate a new token on X and save its refresh token as `X_REFRESH_TOKEN`.
- To test the sign-in without posting: **Actions**, **Underchart on X**, **Run workflow**, and tick the check box.
- To post something of your own, add a text file of up to 280 characters to `x/updates`. This folder is public, so don't leave drafts here.
- Posts are text only. Pictures need the `media.write` permission, which X's own token page doesn't offer yet. With a token that has it, set the variable `PICTURES` to `on`.
- Links are blocked because X charges much more for them. Set the variable `ALLOW_LINKS` to `on` to allow them.
- What it has posted is kept on the `x-state` branch. It never replies to anyone.
