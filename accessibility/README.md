# Bob Accessibility

This is a separate Windows x64 package for an authorized signing and review process. **The source checkout is disabled.** Its publisher pin is empty. The normal per-user Bob installer cannot activate the companion. No key, certificate, automatic installer, persistent service or scheduled task is included.

## What the first profiles cover

Only the foreground, elevated, classic English **Find** dialog of an explicitly reviewed Microsoft Notepad or WordPad image can qualify. The release owner can enable either exact image. New Windows builds and different dialogs need fresh review. Store Notepad, editors, document bodies, other fields and setup wizards are outside the profiles. An installer can attach writes or program launches to an innocuous caption such as Next, even when its hosting process is signed. Never add a general match for that caption.

For a supported job, Bob asks on his bar to work in the named Find dialog as administrator for this job for up to ten minutes. Choose **Yes on the bar**. A visible frame must be acknowledged. Bob can report the two known controls, their enabled state and which has focus. He can invoke **Find Next** by name. To replace **Find what**, focus that edit yourself and confirm the short literal search phrase on the bar. The companion never reads the edit value or returns search results from the document. Windows can still refuse access. [Microsoft's UIAccess requirements and integrity limits](https://learn.microsoft.com/en-us/windows/win32/winauto/uiauto-securityoverview) explain why UIAccess alone cannot authorize every administrator session.

Try “Read controls”, “What has focus?”, “Type violet and press Find Next” or “Press Find Next”. The protected agent path handles these requests locally. It declines credentials, short codes and unsupported instructions.

Stop in Bob, switch windows or end the job to revoke. Locking, sleeping, changing accounts, losing the frame, a pipe failure or the deadline also ends access. A single dispatched UI Automation operation may already have taken effect. Check the app before trying again. History must be enabled and writable. The companion steps use the existing job's History retention and deletion controls. They identify the app, permission and operation, without the phrase, other window names or control values. Protected jobs use a generic History title.

## Offline verification

Use x64 Node with the repository dependencies and the Windows .NET Framework 4.x x64 compiler and WPF assemblies. Run from the repository root.

```powershell
node accessibility/build.js check
node --test test/assist-access-63.test.js
```

The check builds both manifests into separate unsigned, unconfigured executables under `accessibility/out/check`. Only the isolated policy test executable is run. The JavaScript tests simulate the desktop, approval, renderer, power events, clock and pipe. They use real local journal files in a disposable test home. Neither test installs, signs, starts a companion, opens the desktop or elevates. Never distribute check outputs.

## Release engineering

1. Use a controlled release machine and a reviewed clean source tree. Complete independent review and the isolated verification plan in [THREAT-MODEL.md](THREAT-MODEL.md) before distribution. An authorized release owner supplies the signing workflow. Keep credentials and private keys outside this tree.
2. Set the export in `src/main/assist-access/publisher.js` in the release tree to the uppercase 64-digit SHA-256 digest of the **DER signing leaf certificate**. The host, companion and installer use this same pinned Authenticode publisher. Changes to the pin require a coordinated rebuild.
3. Produce a separate signed, installer-protected, machine-wide x64 Bob at `%ProgramFiles%\Bob\Bob.exe` with `resources\app.asar` and all DLLs, native modules, unpacked content and parent directories writable only by administrators or the system. Protect the update path too. Keep Bob unelevated. Use a normal main-process entry with no extra arguments. Reject debugging, arbitrary preload paths and alternate app sources. Preserve renderer sandboxing, context isolation and the island sender check.
4. Before signing Bob, disable `RunAsNode`, `EnableNodeOptionsEnvironmentVariable` and `EnableNodeCliInspectArguments`. Enable `OnlyLoadAppFromAsar` and `EnableEmbeddedAsarIntegrityValidation`. Embed the matching Windows `Integrity/ElectronAsar` resource. See [Electron fuses](https://www.electronjs.org/docs/latest/tutorial/fuses) and [ASAR integrity](https://www.electronjs.org/docs/latest/tutorial/asar-integrity). The companion build reads the required fuse states. The release reviewer must also verify that the archive is the reviewed one, that changing it prevents startup, and that extra command-line privileges are unavailable.
5. Verify the exact target images, their Microsoft signatures and control behavior on the intended Windows release. Pass absolute paths to the **finished, signed** Bob host and reviewed Windows images, using `-` for one omitted profile. Only embedded Authenticode is accepted for Bob. Catalog signatures are allowed for Windows targets. The helper pins the full SHA-256 digests of Bob, its archive and each enabled Windows image.

```powershell
node accessibility/build.js companion "D:\release\Bob\Bob.exe" "D:\reviewed\notepad.exe" -
```

6. Have the authorized signer sign and timestamp `out/companion/BobAccessibility.unsigned.exe` as `BobAccessibility.exe` with the UIAccess manifest intact. Independently verify its provenance and signature. The next stage embeds exactly the supplied signed release image in a separate setup executable.

```powershell
node accessibility/build.js setup "D:\release\BobAccessibility.exe"
```

7. Have the authorized signer sign and timestamp `out/setup/BobAccessibilitySetup.unsigned.exe` as `BobAccessibilitySetup.exe`. Verify the final signatures, manifests, installed ACLs, matching payload and release hashes. Never change the binaries after signing. Rebuild for each signed Bob or approved Windows image update. A missing trust chain or unavailable mandatory revocation evidence can prevent use. Neither component imports certificates or relaxes Windows policy.

## Installation and removal of approved releases

Close Bob. Verify the separate setup package's publisher before opening it. Windows requests normal administrator consent for setup. Confirm installation only if you want it. Setup creates `%ProgramFiles%\Bob Accessibility` with a protected ACL and places the pre-signed `BobAccessibility.exe` there. Restart the matching signed Bob. Never elevate Bob or the companion manually. An existing directory blocks replacement.

To remove, close Bob and run the approved signed `BobAccessibilitySetup.exe /remove`. Confirm the Windows and setup prompts. It removes only its exact companion and the empty installation directory. Unexpected files are left alone. Remove a previous version before installing a replacement. Removing the companion leaves ordinary Bob and existing History in place.

## Main-process integration

- The automatic `parts/accessibility.js` loader registers `agent.assistAccess(cmd, batch)` only for a verified installation. Call it first in `Agent.execute` for every command, before other dispatch including browser and disk actions. A true result consumes the command. Refusals throw with `pushedBack` and must end the step. A false result continues the ordinary path.
- `agent.assistPrivate?.(hwnd)` protects the elevated target or owner and holds the current job private through cancellation. `agent.assistLocal()` handles protected requests before the agent warms a screenshot, constructs a model request or follows a saved route. The ordinary Screen restriction check, Undo watcher, journal summary and Workshop preview also consult the boundary.
- Supported commands are `read`, `read for focus`, `press Find Next` and `type` with a short literal phrase. Numbered targets, coordinates, shell instructions, other keys, clipboard, repeated commands and selection reads have no companion route.
- In the sender-checked `island:answer` handler, offer `parts.accessibility?.answer?.(Number(id), yes === true)` first. Only a falsy return goes to `agent.answer`. The shared approval ID and exact pending object must match. Voice and Crew cannot mark an affirmative as an island answer.
- Listen in the main process for `talk.on('accessibility-frame', (rect, shown) => …)`. A non-null rectangle contains only physical `{x, y, w, h}`. Call `shown(true)` after the non-activating frame is loaded, visible and positioned. A null rectangle closes it. Emit `talk.emit('accessibility-frame-lost')` on loss. A stop affordance may call `parts.accessibility?.stop?.()`. No control text or operating-system handle goes to the frame.
