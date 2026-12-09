# DeGemini privacy policy

_Last updated: 9 December 2026_

DeGemini is a browser extension that hides Gemini and other AI features on Google websites. It is built to know nothing about you.

## What DeGemini collects

Nothing. DeGemini does not collect, store, transmit, sell or share any personal data, browsing history, document contents, email contents or search queries.

## What DeGemini stores

Your DeGemini settings (which apps and features are switched on, and any custom rules you add) are saved with the browser's `storage.sync` API. Chrome or Firefox keeps them in your browser profile and, if you have Chrome Sync or Firefox Sync turned on, syncs them between your own devices. DeGemini's developers never receive them.

## Network access

DeGemini makes no network requests. It has no servers, analytics, telemetry, crash reporting, ads or remote code.

## Page access

DeGemini runs on Google Search (all Google country domains), Gmail, Google Docs, Sheets, Slides, Forms, Drive, Calendar, Keep, Chat, Meet, Maps, Photos and YouTube to hide AI features and subscription promotions. It also runs on gemini.google.com to hide the Upgrade button. It reads only the labels and attributes of the page's own buttons, menus and panels to decide what to hide, and it deliberately skips document, spreadsheet, slide, file-list, email and search-result content.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Save your settings. |
| Access to the Google sites listed above | Hide AI features on those pages. |

## Contact

Questions: open an issue at <https://github.com/doesthings/degemini/issues>.
