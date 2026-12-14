# Coupon sync

Reads coupons from your website or affiliate feed into the game's database. Use a site only if its terms allow it. Your affiliate network's own coupon API or feed is the safest source, and it also gives you the right tracking links.

## Set it up in `scraper_config.json`

1. Replace `url` (`TODO: INSERT_TARGET_WEBSITE_URL_AND_AUTH_HERE`) with the page or API address.
2. `auth.value`: the key, if the site needs one. Leave the TODO text if it doesn't. To keep the key out of the file, write `env:MY_KEY` and set an environment variable called `MY_KEY`.
3. `type`:
   - `json` for an API. `json.items` is the path to the list, and `json.fields` says which field is which.
   - `html` for a web page. `html.item` is the CSS selector of one coupon card, and `html.fields` are selectors inside that card. Use `{ "selector": "...", "attr": "href" }` to read an attribute.
4. Run `npm run scrape:test`. It prints what was found and saves nothing. Adjust the selectors until the table looks right.
5. Run `npm run admin` and press **Sync Coupons from Website**.

| Setting | Meaning |
|---|---|
| `auto_publish` | `false`: new coupons arrive paused, and you press **Show** after checking them. `true`: they go live at once. |
| `default_coin_cost` | Price of new coupons. Change single prices in the portal. |
| `timezone` | Used when the site gives a date without a time. |

Coupons are skipped if the brand, title or code is missing, if the date can't be read, or if they have expired. The same brand and code is never added twice. A repeat sync updates the text, link and date, but never your coin cost or the paused state. Pages that load their coupons with JavaScript, or whose `robots.txt` disallows it, can't be read: use an API for those.

## Run it on a schedule (optional)

1. Firebase console > Project settings > Service accounts > Generate new private key. Save the file **outside this project folder**. Anyone who has it controls your database.
2. Set the environment variable `GOOGLE_APPLICATION_CREDENTIALS` to that file's path.
3. In Windows Task Scheduler, run `npm run scrape` in the game folder, for example once a day.
