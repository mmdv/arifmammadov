# arifmammadov.com

A static site with no build step. Pushing to `main` updates the live site on Hostinger.

## After cloning

Turn on the commit hook (needs Node 20.11 or newer):

    git config core.hooksPath .githooks

Before each commit it adds `?v=<hash>` to every link to a CSS, JS, font, image or PDF file. A version changes only when that file changes, so never edit them by hand.

## When projects or experience change

Update `index.html` (including its JSON-LD block), `index.md` and `profile.json`. AI agents read the last two.

## Run locally

    python3 -m http.server 8765

`.htaccess` rules and `mcp.php` need Apache or LiteSpeed with PHP, so they only work on the server.
