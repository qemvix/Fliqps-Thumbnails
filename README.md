# Fliqps Thumbnails

Static website on GitHub Pages. Accounts use Supabase (sign-in, database and file storage). No build step.

Live: https://qemvix.github.io/Fliqps-Thumbnails/

## Files

- `public/index.html`: the whole site (single page). Sections: how it works, gallery, made by hand, pricing, FAQ, account, background.
- `public/css/site.css`: styles. Colours are variables at the top.
- `public/js/config.js`: public Supabase URL and publishable key. Never put the secret key here.
- `public/js/auth.js`: Discord and Google sign-in.
- `public/js/background.js`: background customiser (saved per visitor in the browser).
- `public/js/site.js`: highlights the current section in the menu.
- `public/signin.html`, `account.html`, `handmade.html`: forward to the matching section of `index.html`.
- `.github/workflows/pages.yml`: deploys `public/` to GitHub Pages on each push to `main`.

## Supabase settings

- Authentication > Providers: Discord and Google enabled.
- Provider callback URL (set in Discord and Google): `https://horzkldozfjqexsaqlte.supabase.co/auth/v1/callback`
- Authentication > URL Configuration: Site URL is the live site. `account.html` is an allowed redirect URL.

Client secrets for Discord and Google live only in the Supabase dashboard.

## Status

Built: single page, sign-in and account panel, background customiser.

Not built yet: requests, messaging with poll replies, admin panel, profile pictures, gallery content.

All items from the client's confirmation list are now live on the page. No `[CONFIRM]` markers remain.

## Legacy files

`server.js`, `lib/`, `package.json`, `package-lock.json` and `.env.example` are an earlier Node server. GitHub Pages does not run them and the site no longer uses them. Remove them once the client agrees.
