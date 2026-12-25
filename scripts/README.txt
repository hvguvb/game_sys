JUE-GO | Offline setup

For everyday use, see Owner-Guide-ar.txt in this folder.

1. On the old dashboard, export a JSON backup in Settings if you have any records.
2. Copy the ZIP to the lounge computer and extract it to a local folder.
3. On Windows 10, use an up-to-date installation of Google Chrome.
4. Double-click Install.vbs. It copies the app to %LOCALAPPDATA%\JUE-GO and creates a desktop shortcut.
   If it asks for Chrome's location, right-click the Chrome shortcut, choose Properties, and copy the Target path ending in chrome.exe. Paste only the executable path, without any extra arguments. If Chrome is not installed, install it before running this setup.
5. Open Check.html in Chrome twice, fully closing Chrome between runs. Check that the second run passes.
6. Open the desktop shortcut in a regular Chrome window. Keep using the same Windows account, Chrome profile and file location. Never run from inside the ZIP.
7. Use a separate Chrome profile for testing. Open a test business day, pause a screen, close Chrome completely and reopen the shortcut. Verify the paused screen is still there. Check backup export and restore. Switch back to the regular profile for real sales. Restore your original backup only after checking the preview. Restore replaces local records.

If scripts are disabled, copy the extracted folder to a permanent local location and open JUE-GO.html with Chrome each time.

Closing a day saves a full JSON backup and an Arabic Excel report for that shift.
By default, check Chrome downloads for one ZIP and extract it before restoring the JSON.
For separate files, go to Settings > Backup, choose a dedicated JUE-GO folder and grant write access.
Check Backups and Reports inside that folder. If access fails, check Downloads for the ZIP.
Keep this folder private because the files include customer names and unpaid balances.

Data lives in the browser profile. Moving the HTML file alone does not move your records.
Do not use private browsing or clear site data. Keep a daily JSON backup on separate storage.
If the dashboard looks empty, check the browser profile and location before recording sales.
For an update, back up first, close JUE-GO, and run Install.vbs from the new extracted folder.

This package requires no internet, Node.js or Docker.
