Option Explicit
Dim shell, fs, folder, source, chrome, shortcut, app, path, key, candidate
Set shell = CreateObject("WScript.Shell")
Set fs = CreateObject("Scripting.FileSystemObject")
source = fs.GetParentFolderName(WScript.ScriptFullName)
folder = shell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\JUE-GO"
app = folder & "\JUE-GO.html"
chrome = ""
For Each path In Array("%ProgramFiles%\Google\Chrome\Application", "%ProgramFiles(x86)%\Google\Chrome\Application", "%LOCALAPPDATA%\Google\Chrome\Application")
  candidate = shell.ExpandEnvironmentStrings(path) & "\chrome.exe"
  If fs.FileExists(candidate) Then
    chrome = candidate
    Exit For
  End If
Next

' Chrome can also be installed in a custom folder registered with Windows.
If chrome = "" Then
  For Each key In Array("HKCU\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe\", "HKLM\Software\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe\", "HKLM\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\App Paths\chrome.exe\")
    On Error Resume Next
    candidate = shell.RegRead(key)
    If Err.Number <> 0 Then candidate = ""
    Err.Clear
    On Error GoTo 0
    candidate = Replace(candidate, Chr(34), "")
    If fs.FileExists(candidate) Then
      chrome = candidate
      Exit For
    End If
  Next
End If

If chrome = "" Then
  candidate = InputBox("Chrome was not found automatically. Right-click the Chrome shortcut, open Properties, and paste the Target path to chrome.exe here. Leave empty to cancel.", "JUE-GO")
  candidate = Replace(Trim(candidate), Chr(34), "")
  If fs.FileExists(candidate) Then chrome = candidate
End If
If chrome = "" Then
  MsgBox "Chrome was not found. See README.txt for manual setup.", 48, "JUE-GO"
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
