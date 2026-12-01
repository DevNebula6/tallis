# Tallis: public pages

The public website for the Tallis Android app by Vyoma Studios, served by GitHub Pages from `main`:

- `/`: the Tallis showcase. The page is a Tallis ledger that writes itself: a live demo turns made-up bank SMS into book entries, then the product film, the features, the pup, privacy, Free and Premium, and who built it.
- `/privacy/`: the privacy policy (the URL to give Google Play)
- `/terms/`: terms of service, including Tallis Premium billing
- `/delete-data/`: how to delete your data

## Rules

- Static files only. Scripts are first-party and make no network requests: no cookies, storage, analytics, trackers, CDNs or third-party embeds. The privacy section on the home page says so, so keep it true.
- Every number on the home page is real or labelled as made-up demo data. Don't add users, ratings, reviews or prices that don't exist.
- The privacy policy comes from `docs/legal/PRIVACY_POLICY.md` in the app repository. Change both together, before shipping any app version that changes how data is handled.
- The terms of service live only here, in `terms/index.html`. Update them before Tallis Premium launches if prices, the trial or the features change.

## Files

- `index.html`, `assets/home.css`, `assets/js/home.js`: the home page.
- `assets/js/pup.js`, `assets/js/motion.js`: copies of the app's mascot rig (`docs/design/mascot/` in the app repo). `assets/js/pup-live.js` plays it live on the page. Copy both files again when the rig changes.
- `assets/site.css`: the legal pages.
- `assets/fonts/`: Unbounded, Manrope and JetBrains Mono (SIL OFL 1.1, licences beside them), subset to Latin plus ₹.
- `media/`: the product film and builder cut (web encodes of `output/motion/showcase-v2/renders` in the app repo), their posters, app screens and UI slips cut from the showcase footage (real Tallis on an emulator; every alert, account and amount is made up), the icon and the share image.

## When Tallis goes public on Google Play

The Play buttons already point to `https://play.google.com/store/apps/details?id=money.tallis`. Once the listing is public, remove the "closed testing / Ask to join the test" notes in `index.html` (in the hero and on the back cover).
