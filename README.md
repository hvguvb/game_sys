# JUE-GO

Arabic dashboard for six PS4 screens and one PS5 screen. The owner opens and closes each business day manually, so an overnight shift stays together.

## Development

Use Node.js and npm on the development computer. Run `npm ci` and then `npm run dev`.

- `npm run lint` checks the source.
- `npm test` builds the web app and runs the shift tests in Microsoft Edge.
- `npm run offline` creates the standalone app and refreshes `release/JUE-GO-Offline.zip`.

To test the standalone build in Google Chrome with the network disabled, run these commands in PowerShell after building it.

```powershell
$env:JUEGO_OFFLINE = '1'
try { node --test tests/shift.test.mjs }
finally { Remove-Item Env:JUEGO_OFFLINE }
```

## Installation and records

Extract the ZIP on the lounge laptop and follow [the setup guide](scripts/README.txt). Use the same Windows account, Chrome profile and application path every day. Chrome stores live records in IndexedDB. Export a JSON backup before moving or updating the app.

Closing a day exports a full JSON backup and an Excel report for that day. If the selected folder is unavailable, check Chrome downloads for a ZIP containing both files. Extract the JSON to restore records. Restoring replaces the current data. Keep backups private and copy them to separate storage.
