Option Explicit
Dim shell, fs, folder, source, chrome, shortcut, app, path
Set shell = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
source = fs.GetParentFolderName(WScript.ScriptFullName)
folder = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\JUE-GO"
app = folder & "\JUE-GO.html"
For Each path In Array("%ProgramFiles%\Google\Chrome\Application", "%ProgramFiles(x86)%\Google\Chrome\Application", "%LOCALAPPDATA%\Google\Chrome\Application")
  chrome = shell.ExpandEnvironmentStrings(path) & "\chrome.exe"
  If fs.FileExists(chrome) Then Exit For
Next
If Not fs.FileExists(chrome) Then
  MsgBox "Chrome was not found in its standard locations. See README.txt.", 48, "JUE-GO"
  WScript.Quit 1
End If
If CInt(Split(fs.GetFileVersion(chrome), ".")(0)) < 109 Then
  MsgBox "This build targets Chrome 109 or later. Check the Chrome version before installing.", 48, "JUE-GO"
  WScript.Quit 1
End If
If fs.FileExists(app) Then
  If MsgBox("Export a backup and close the app before updating. Replace the app file now?", 36, "JUE-GO") <> 6 Then WScript.Quit
End If
If Not fs.FolderExists(folder) Then fs.CreateFolder folder
fs.CopyFile source & "\JUE-GO.html", app, True
fs.CopyFile source & "\LICENSES.txt", folder & "\LICENSES.txt", True
Set shortcut = shell.CreateShortcut(shell.SpecialFolders("Desktop") & "\JUE-GO.lnk")
shortcut.TargetPath = chrome
shortcut.Arguments = Chr(34) & app & Chr(34)
shortcut.WorkingDirectory = folder
shortcut.Save
MsgBox "Ready. Open JUE-GO from your desktop.", 64, "JUE-GO"
