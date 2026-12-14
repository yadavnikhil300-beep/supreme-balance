# Go-live checklist

Right now everything is off: no ads are requested, and the Rewards screen says "Coming Soon". The game can be tested like this without Firebase.

| Switch | Default | Where it is changed |
|---|---|---|
| `ADS_ENABLED` | `false` | Admin Portal |
| `COUPONS_LIVE` | `false` | Admin Portal |
| `COUPON_COOLDOWN_SECONDS` | `10800` (3 hours) | Admin Portal, in hours |

The defaults in `src/app-config.js` stay `false` even after launch. They are the safe fallback when a phone can't reach the server. Go live with the switches in the Admin Portal.

## A. Connect Firebase (once, before the build you publish)

An app built without these values can never be switched on remotely, so do this before building the final AAB.

1. [console.firebase.google.com](https://console.firebase.google.com) > **Add project**. The free Spark plan is enough to start.
2. **Build > Authentication > Sign-in method**: turn on **Anonymous** (players) and **Email/Password** (you).
3. **Authentication > Users > Add user**: your email and a strong password. Copy the **User UID**.
4. **Build > Firestore Database > Create database**, in production mode. Choose a region near your players, for example `asia-south1` (Mumbai).
5. **Firestore > Rules**: paste all of `firebase/firestore.rules` and press **Publish**. Without this, the 3 hour limit and the hidden codes are not protected.
6. **Firestore > Data > Start collection**: collection `admins`, document ID = your User UID, one field such as `name` = `me`.
7. **Project settings > General > Your apps > Web app (`</>`)**: register an app, then copy `projectId` and `apiKey` into `src/app-config.js`.
8. Google Cloud console > **APIs & Services > Credentials**: limit this API key to *Identity Toolkit API*, *Token Service API* and *Cloud Firestore API*. Don't choose the "Android apps" restriction, because the game runs in a WebView and would be blocked.
9. Run `npm run admin`, open <http://127.0.0.1:4680/admin-portal/> and sign in. Leave both switches off and press **Save and push live** once. This creates `config/app`.

## B. Coupons

1. Add coupons by hand in the portal, or:
2. Put your coupon source in `scraper/scraper_config.json` where it says `TODO: INSERT_TARGET_WEBSITE_URL_AND_AUTH_HERE`, check it with `npm run scrape:test`, then press **Sync Coupons from Website**. Details are in `scraper/README.md`.
3. Synced coupons arrive paused. Check each one, then press **Show**.
4. Only list coupons you are allowed to give out, and use brand names the way your affiliate agreement allows.

## C. Build

1. `android/app/build.gradle`: raise `versionCode` by 1 if any file was already uploaded to Play Console. The first upload can stay at 1.
2. `npm run apk` gives a test build: `android/app/build/outputs/apk/debug/`.
3. `npm run aab` gives the Play Store build: `android/app/build/outputs/bundle/release/`. It needs Java 21 and the Android SDK, and the signing key in `supreme-balance-signing` in your user folder. Back that folder up.
4. Install the **release** build on a phone (Play internal testing does this) and play a few levels. Debug working doesn't prove release works.

## D. Play Console

- [ ] **Privacy policy** link. It must mention AdMob, Firebase and the anonymous player ID.
- [ ] **Data safety** form: AdMob (device IDs, ad data) and Firebase (user ID).
- [ ] **Contains ads**: yes, even if they are switched on later.
- [ ] **Target audience**: coupons and affiliate links don't suit children. Choose 13+ or 18+.
- [ ] **App access and content**: describe the Rewards store honestly, including that offers link to partner sites.
- [ ] Closed testing, if your account needs it (12 testers for 14 days for many new personal accounts). Keep `ADS_ENABLED` off during it.

## E. Launch day

1. The app is live on Google Play, and AdMob shows it as approved and linked to the store listing.
2. AdMob > Privacy & messaging: the consent message is published.
3. Add your own phones as **test devices** in AdMob. Never tap your own live ads.
4. Portal: turn on `COUPONS_LIVE`, save, and redeem one coupon on your phone to check the code and the link.
5. Portal: turn on `ADS_ENABLED` and save.
6. Phones pick up changes when the game is opened or resumed, within about 10 minutes.

**Something wrong?** Turn the switch off in the portal. It works without an app update.

## Good to know

- **Ads and coupons stay separate.** AdMob doesn't allow ad rewards that can be exchanged for things of real-world value. Coins from a 2× reward therefore work in the game but not for coupons, and the Rewards screen says so. Don't remove this, and never write "watch ads to get coupons" in the game or the store listing.
- **What the server protects:** the cooldown, the price, expired or paused coupons, and the codes, which a player can read only after redeeming. Changing the phone's date does nothing.
- **What it can't protect:** coins are counted on the phone, so someone with a modified phone can fake them. Clearing the app's data or reinstalling gives a new anonymous player with no wait, and also no coins. The cooldown still limits each player. If valuable codes get abused, the next step is accounts plus a server-side coin balance (Cloud Functions, paid Blaze plan).
- A coupon code is the same for everyone who redeems it, so one player can share it with another. Prefer codes that are meant to be used by many people.
- While ads are off, retries, next level and 2× coins are free. Players will notice when that changes.
