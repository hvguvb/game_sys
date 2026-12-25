# JUE-GO

Arabic dashboard for six PS4 screens and one PS5 screen. The owner opens and closes each business day manually, so an overnight shift stays together.

## Development

Use Node.js and npm on the development computer. Run `npm ci` and then `npm run dev`.

- `npm run lint` checks the source.
- `npm test` builds the web app and runs the shift tests in Microsoft Edge.
- `npm run offline` creates the standalone app and refreshes `release/JUE-GO-Offline.zip`.
- `npm run test:offline` builds the standalone app and tests it in Chrome with networking disabled.

## Installation and records

Extract the ZIP on the lounge laptop and follow [the setup guide](scripts/README.txt). A short [Arabic owner guide](scripts/Owner-Guide-ar.txt) is included. Use the same Windows account, Chrome profile and application path every day. Chrome stores live records in IndexedDB. Export a JSON backup before moving or updating the app.

Closing a day exports a full JSON backup and an Excel report for that day. If the selected folder is unavailable, check Chrome downloads for a ZIP containing both files. Extract the JSON to restore records. Restoring replaces the current data. Keep backups private and copy them to separate storage.
