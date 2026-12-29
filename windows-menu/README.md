# Ask Bob in the menus of Windows

`Files.cs` becomes `BobFiles.exe`. Windows starts it when somebody uses “Ask Bob” or “Send to”, and never before. It writes the names of the chosen files into Bob's folder and ends. “Ask Bob” takes any number of files; “Send to” is limited by the length of a command line, a few hundred files. The lines of the menu are in `src/main/right-click/menu.js`; Bob writes them into the registry of the person who is signed in.

`package` holds the package for the short menu of Windows 11 and the share window: a small library that says which lines fit (`Menu.cpp`), a program that takes what is shared (`Share.cs`), and the manifest.

## Signing

Windows only takes this package if somebody signed it whom the PC trusts already. The build compiles it every time, so that it cannot rot, but puts it into the installer only when it is signed:

- `BOB_SIGN_THUMBPRINT`: the thumbprint of a code signing certificate in the builder's own store
- `BOB_SIGN_PUBLISHER`: the subject of that certificate, exactly as it is written there

Without it Bob uses the menu that works for everybody, and says so in Settings. He never adds a certificate to a PC, never turns on developer mode and never asks for an administrator.

`uninstall.nsh` and `package/menu.h` are made from `src/main/right-click` with `node windows-menu/build.js --lists`.
