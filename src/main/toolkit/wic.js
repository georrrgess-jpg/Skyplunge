'use strict';
// Pictures that a browser cannot open, such as HEIC from an iPhone and TIFF from a scanner: Windows itself can, once
// it has the part for them, and hands them over as JPG. It is asked through a small script, as in ../ocr/windows.js.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

const SCRIPT = `
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
  $null = [Windows.Storage.StorageFile, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Storage.StorageFolder, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Storage.StorageStreamTransaction, Windows.Storage, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.BitmapEncoder, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
  $null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType = WindowsRuntime]
  $tasks = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
  $asked = $tasks | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation' + [char]96 + '1') } | Select-Object -First 1
  $done = $tasks | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
  function Await($what, $type) { $t = $asked.MakeGenericMethod($type).Invoke($null, @($what)); $null = $t.Wait(-1); return $t.Result }
  $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($env:BOB_FROM)) ([Windows.Storage.StorageFile])
  $in = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($in)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $bmp = Await ($dec.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore, [Windows.Graphics.Imaging.BitmapTransform]::new(), [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::ColorManageToSRgb)) ([Windows.Graphics.Imaging.SoftwareBitmap])
  $dir = Await ([Windows.Storage.StorageFolder]::GetFolderFromPathAsync([IO.Path]::GetDirectoryName($env:BOB_TO))) ([Windows.Storage.StorageFolder])
  $out = Await ($dir.CreateFileAsync([IO.Path]::GetFileName($env:BOB_TO), [Windows.Storage.CreationCollisionOption]::ReplaceExisting)) ([Windows.Storage.StorageFile])
  $write = Await ($out.OpenTransactedWriteAsync()) ([Windows.Storage.StorageStreamTransaction])
  $enc = Await ([Windows.Graphics.Imaging.BitmapEncoder]::CreateAsync([Windows.Graphics.Imaging.BitmapEncoder]::PngEncoderId, $write.Stream)) ([Windows.Graphics.Imaging.BitmapEncoder])
  $enc.SetSoftwareBitmap($bmp)
  $null = $done.Invoke($null, @($enc.FlushAsync())).Wait(-1)
  $null = $done.Invoke($null, @($write.CommitAsync())).Wait(-1)
  [Console]::Out.Write('OK')
} catch {
  $x = $_.Exception
  while ($x.InnerException) { $x = $x.InnerException }
  [Console]::Out.Write('ERR {0:X8} {1}' -f $x.HResult, $x.Message)
}
`;
const END = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]); // how every PNG ends
const MISSING = /88982F50|88982F07|88982F8B|C00D5212|80070490/i; // no part for this kind of picture

/** @returns the picture as a PNG */
async function throughWindows(file, { run = execFile } = {}) {
  const name = path.extname(file).slice(1).toUpperCase();
  if (process.platform !== 'win32' && run === execFile) throw Object.assign(new Error(`${name} pictures can’t be opened here`), { said: true });
  const to = path.join(await fs.promises.realpath(os.tmpdir()).catch(() => os.tmpdir()), `bob-${process.pid}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.png`);
  try {
    const out = await new Promise((resolve) => run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', SCRIPT], { windowsHide: true, timeout: 40e3, encoding: 'utf8', env: { ...process.env, BOB_FROM: file, BOB_TO: to } }, (e, said) => resolve(String(said || e?.message || ''))));
    if (!out.startsWith('OK')) {
      if (MISSING.test(out)) throw Object.assign(new Error(/^hei/i.test(name) ? 'Windows can’t open HEIC pictures yet. Install “HEIF Image Extensions”, free in the Microsoft Store, and ask me again' : `Windows can’t open this ${name} picture`), { said: true });
      throw Object.assign(new Error(`I couldn’t open “${path.basename(file)}”`), { said: true, detail: out.slice(0, 300) });
    }
    // Windows says that it is written a moment before all of it is there.
    for (let i = 0; ; i++) {
      const bytes = await fs.promises.readFile(to);
      if (i > 9 || run !== execFile || bytes.subarray(-8).equals(END)) return new Uint8Array(bytes);
      await new Promise((r) => setTimeout(r, 60));
    }
  } finally {
    await fs.promises.unlink(to).catch(() => {});
  }
}

module.exports = { throughWindows };
