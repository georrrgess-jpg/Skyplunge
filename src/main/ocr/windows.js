'use strict';
// The reader of pictures that is built into Windows (Windows.Media.Ocr), offline and free.
//
// It is reached through a small script in PowerShell, which every Windows 10 and 11 has. Calling
// it from this process would mean to know the slots of two dozen interfaces by heart, and a wrong
// one takes Bob down with it; a broken picture could do so as well. The script is another program,
// so whatever happens there stays there. It is started once and kept for the next page, since its
// start takes a second and a page only a few tenths. Windows also draws the pages of a PDF there,
// so that Bob needs no canvas for them.
//
// The two talk over a pipe with a name that nobody can guess. The usual input is not used, because
// PowerShell itself reads along there. Pictures of the screen go through the pipe and never to the disk.

// Each of them has to be called by its full name once, before the short one is known.
const TYPES = [
  'Storage.StorageFile', 'Storage.FileAccessMode', 'Storage.Streams.InMemoryRandomAccessStream', 'Storage.Streams.IRandomAccessStream',
  'Globalization.Language', 'Graphics.Imaging.BitmapDecoder', 'Graphics.Imaging.SoftwareBitmap', 'Graphics.Imaging.BitmapTransform',
  'Graphics.Imaging.BitmapBounds', 'Graphics.Imaging.BitmapRotation', 'Graphics.Imaging.BitmapInterpolationMode', 'Graphics.Imaging.BitmapPixelFormat',
  'Graphics.Imaging.BitmapAlphaMode', 'Graphics.Imaging.ExifOrientationMode', 'Graphics.Imaging.ColorManagementMode', 'Graphics.Imaging.PixelDataProvider', 'Media.Ocr.OcrEngine',
  'Media.Ocr.OcrResult', 'Data.Pdf.PdfDocument', 'Data.Pdf.PdfPageRenderOptions',
];

/** Everything in one long argument, so there is no double quote in it anywhere. */
const script = (pipe) => `
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$io = New-Object IO.Pipes.NamedPipeClientStream('.', '${pipe}', [IO.Pipes.PipeDirection]::InOut)
$io.Connect(10000)
$utf = New-Object Text.UTF8Encoding($false)
$in = New-Object IO.StreamReader($io, $utf, $false, 65536)
$out = New-Object IO.StreamWriter($io, $utf, 65536)
$tab = [string][char]9
function Clean($t) { return ([string]$t) -replace '[\\t\\r\\n]+', ' ' }
function Trouble($e) {
  $x = $e.Exception
  while ($x.InnerException) { $x = $x.InnerException }
  $code = '{0:X8}' -f $x.HResult
  $kind = 'failed'
  if ($code -eq '8007052B') { $kind = 'locked' }
  if ($code -eq '80070020' -or $code -eq '80070005') { $kind = 'busy' }
  if ($code -eq '80070002' -or $code -eq '80070003') { $kind = 'gone' }
  if ($code -eq '88982F50' -or $code -eq '88982F07' -or $code -eq '88982F8B') { $kind = 'unknown' }
  if ($x.Message -like 'bob:*') { $kind = $x.Message.Substring(4) }
  return ('ERR' + $tab + $kind + $tab + $code + ' ' + (Clean $x.Message))
}
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime
${TYPES.map((t) => `  $null = [Windows.${t}, Windows.${t.replace(/\.\w+$/, '')}, ContentType = WindowsRuntime]`).join('\n')}
  $all = [WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 }
  $asked = $all | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq ('IAsyncOperation' + [char]96 + '1') } | Select-Object -First 1
  $done = $all | Where-Object { $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction' } | Select-Object -First 1
  function Await($what, $type) {
    $task = $asked.MakeGenericMethod($type).Invoke($null, @($what))
    $null = $task.Wait(-1)
    return $task.Result
  }
  function AwaitDone($what) { $null = $done.Invoke($null, @($what)).Wait(-1) }
  $rewind = [Windows.Storage.Streams.IRandomAccessStream].GetMethod('Seek')
  $most = [int][Windows.Media.Ocr.OcrEngine]::MaxImageDimension
  $tags = @([Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages | ForEach-Object { $_.LanguageTag })
  $own = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages()
  $first = ''
  if ($own) { $first = $own.RecognizerLanguage.LanguageTag } elseif ($tags.Count) { $first = $tags[0] }
  $out.WriteLine('READY' + $tab + $first + $tab + ($tags -join ',') + $tab + $most)
} catch { $out.WriteLine((Trouble $_)) }
$out.WriteLine('END')
$out.Flush()

$engines = @{}
function Engine($tag) {
  if (!$engines.ContainsKey($tag)) {
    $e = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage([Windows.Globalization.Language]::new($tag))
    if (!$e) { throw 'bob:language' }
    $engines[$tag] = $e
  }
  return $engines[$tag]
}
# How much it looks like a language. Upside down there are letters as well, but signs in the middle of the words
# and none of the little words that every page is full of.
$little = @{}
foreach ($w in 'the of and to in is for on with that are this you be or not it at der die das und ist mit von den zu nicht ein eine le la les et est des une pour dans que el los las por con para una del il che di per non och att det som en het een van op je og er til'.Split(' ')) { $little[$w] = 1 }
function Sense($lines, $tag) {
  $good = 0; $all = 0; $known = 0; $words = 0
  foreach ($l in $lines) {
    if ($l -eq 'L') { continue }
    $w = $l.Split([char]9)[5]; $n = ($w -replace '[^\\p{L}\\p{N}]', '').Length
    $all += $n; $words += 1
    if ($w -cmatch '^[^\\p{L}\\p{N}]?(\\p{L}\\p{Ll}*|\\p{Lu}+|[\\p{Lo}\\p{M}]+|\\p{N}[\\p{N}.,:/-]*)[^\\p{L}\\p{N}]{0,2}$') { $good += $n }
    if ($little.ContainsKey(($w -replace '[^\\p{L}]', '').ToLowerInvariant())) { $known += 1 }
  }
  return @{ letters = $all; score = $good + 12 * $known; doubt = ($all -lt 12) -or ($good -lt 0.8 * $all) -or ($words -gt 25 -and $tag -match '^(en|de|fr|es|it|pt|nl|sv|da|nb|no)\\b' -and $known -lt 0.06 * $words) }
}

# One picture. A part that is larger than the reader takes is read in strips that overlap a little,
# since text that is made too small for it is lost.
function Look($stream, $rect, $tag, $turn) {
  try { $null = $rewind.Invoke($stream, @([uint64]0)) } catch {}
  $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $pw = [double]$dec.PixelWidth; $ph = [double]$dec.PixelHeight; $ow = [double]$dec.OrientedPixelWidth; $oh = [double]$dec.OrientedPixelHeight
  if ($pw * $ph -gt 150e6) { throw 'bob:large' }
  $x = 0.0; $y = 0.0; $w = $ow; $h = $oh
  $sideways = ($ow -ne $pw) -or ($turn -ne 'None')
  if ($rect -and !$sideways) {
    $p = $rect.Split(','); $x = [Math]::Max(0, [double]$p[0]); $y = [Math]::Max(0, [double]$p[1])
    $w = [Math]::Min([double]$p[2], $ow - $x); $h = [Math]::Min([double]$p[3], $oh - $y)
  }
  if ($w -lt 8 -or $h -lt 8) { throw 'bob:small' }
  $s = [Math]::Min(1.0, $most / $w)
  if ($w -le 2000) { $s = [Math]::Min(2.0, $most / $w) }
  $high = [Math]::Floor($h * $s); $strips = 1; $over = 160
  if ($sideways) { $s = [Math]::Min(1.0, $most / [Math]::Max($w, $h)) }
  elseif ($high -gt $most) {
    $strips = [int][Math]::Ceiling(($high - $over) / ($most - $over))
    if ($strips -gt 10) { $strips = 10; $s = $s * (10 * ($most - $over) + $over) / $high; $high = [Math]::Floor($h * $s) }
  }
  $lines = New-Object Collections.Generic.List[string]
  $angle = 0
  for ($i = 0; $i -lt $strips; $i++) {
    $t = [Windows.Graphics.Imaging.BitmapTransform]::new()
    $t.ScaledWidth = [uint32][Math]::Max(1, [Math]::Floor($pw * $s)); $t.ScaledHeight = [uint32][Math]::Max(1, [Math]::Floor($ph * $s))
    $t.InterpolationMode = [Windows.Graphics.Imaging.BitmapInterpolationMode]::Fant
    $t.Rotation = [Windows.Graphics.Imaging.BitmapRotation]::$turn
    $top = $i * ($most - $over)
    if (!$sideways) {
      $b = New-Object Windows.Graphics.Imaging.BitmapBounds
      $b.X = [uint32][Math]::Floor($x * $s); $b.Y = [uint32]([Math]::Floor($y * $s) + $top)
      $b.Width = [uint32][Math]::Min([Math]::Floor($w * $s), $t.ScaledWidth - $b.X)
      $b.Height = [uint32][Math]::Min([Math]::Min($most, $high - $top), $t.ScaledHeight - $b.Y)
      $t.Bounds = $b
    }
    $bmp = Await ($dec.GetSoftwareBitmapAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::Bgra8, [Windows.Graphics.Imaging.BitmapAlphaMode]::Premultiplied, $t, [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.SoftwareBitmap])
    $r = Await ((Engine $tag).RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult])
    $bmp.Dispose()
    # The reader sets a crooked picture straight by itself, and its places are those of the straight one. Bob knows how far it
    # was turned; strips are turned each about its own middle, so their words are laid back onto the picture here.
    $back = 0.0
    if ($r.TextAngle) { if ($strips -gt 1) { $back = [double]$r.TextAngle * [Math]::PI / 180 } else { $angle = [double]$r.TextAngle } }
    foreach ($line in $r.Lines) {
      $words = @($line.Words)
      if (!$words.Count) { continue }
      # In what two strips share, each has the half that is nearer to it.
      $mid = $words[0].BoundingRect.Y + $words[0].BoundingRect.Height / 2
      if (($i -gt 0 -and $mid -lt $over / 2) -or ($i -lt $strips - 1 -and $mid -ge $most - $over / 2)) { continue }
      $lines.Add('L')
      foreach ($v in $words) {
        $q = $v.BoundingRect; $qx = [double]$q.X; $qy = [double]$q.Y
        if ($back) {
          $mx = $qx + ($q.Width - $b.Width) / 2; $my = $qy + ($q.Height - $b.Height) / 2
          $qx += $mx * ([Math]::Cos($back) - 1) - $my * [Math]::Sin($back); $qy += $mx * [Math]::Sin($back) + $my * ([Math]::Cos($back) - 1)
        }
        $lines.Add(('W', [int][Math]::Round($qx / $s + $x), [int][Math]::Round(($qy + $top) / $s + $y), [int][Math]::Ceiling($q.Width / $s), [int][Math]::Ceiling($q.Height / $s), (Clean $v.Text)) -join $tab)
      }
    }
  }
  return @{ w = [int]$ow; h = [int]$oh; angle = [int][Math]::Round($angle * 10); lines = $lines; turned = [int]($turn -ne 'None') }
}

# The bare points of a picture, for when it has to be made easier to read. Bob does that himself (./improve.js).
function Points($stream) {
  $dec = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
  $pw = [double]$dec.PixelWidth; $ph = [double]$dec.PixelHeight; $ow = [double]$dec.OrientedPixelWidth
  if ($pw * $ph -gt 150e6) { throw 'bob:large' }
  $s = [Math]::Min(1.0, [Math]::Sqrt(5e6 / ($pw * $ph)))
  $t = [Windows.Graphics.Imaging.BitmapTransform]::new()
  $w = [int][Math]::Max(1, [Math]::Floor($pw * $s)); $h = [int][Math]::Max(1, [Math]::Floor($ph * $s))
  $t.ScaledWidth = [uint32]$w; $t.ScaledHeight = [uint32]$h
  $t.InterpolationMode = [Windows.Graphics.Imaging.BitmapInterpolationMode]::Fant
  $all = $null
  foreach ($kind in 'Gray8', 'Bgra8') {
    try {
      $got = Await ($dec.GetPixelDataAsync([Windows.Graphics.Imaging.BitmapPixelFormat]::$kind, [Windows.Graphics.Imaging.BitmapAlphaMode]::Ignore, $t, [Windows.Graphics.Imaging.ExifOrientationMode]::RespectExifOrientation, [Windows.Graphics.Imaging.ColorManagementMode]::DoNotColorManage)) ([Windows.Graphics.Imaging.PixelDataProvider])
      $all = [byte[]]$got.DetachPixelData()
      break
    } catch { if ($kind -eq 'Bgra8') { throw } }
  }
  if ($ow -ne $pw) { $w, $h = $h, $w }
  $per = [int]($all.Length / ($w * $h))
  return ('POINTS', $w, $h, $per, $s.ToString([Globalization.CultureInfo]::InvariantCulture), [Convert]::ToBase64String($all)) -join $tab
}

$doc = $null; $docOf = ''; $docIn = $null; $docNet = $null
# A document of several pages stays at hand from page to page. It is let go of after its last page and before another one.
function Free-Doc {
  $script:doc = $null; $script:docOf = ''
  try { if ($script:docIn) { $script:docIn.Dispose() } } catch {}
  try { if ($script:docNet) { $script:docNet.Dispose() } } catch {}
  $script:docIn = $null; $script:docNet = $null
}
# Windows itself would hold on to the file for as long as this runs, so that nobody could save, move or delete it. This way they can.
function Open-Doc($path) {
  Free-Doc
  try {
    $script:docNet = [IO.File]::Open($path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]'ReadWrite, Delete')
    $script:docIn = [IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($script:docNet)
    $script:doc = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromStreamAsync($script:docIn)) ([Windows.Data.Pdf.PdfDocument])
  } catch {
    Free-Doc
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
    $script:doc = Await ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
  }
}
function Open-File($path) {
  try {
    $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
    return Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream])
  } catch {
    # Another program has it open, or it is one that this way does not show.
    $s = [IO.File]::Open($path, [IO.FileMode]::Open, [IO.FileAccess]::Read, [IO.FileShare]::ReadWrite)
    return [IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream($s)
  }
}
while ($true) {
  $ask = $in.ReadLine()
  if ($null -eq $ask -or $ask -eq 'BYE') { break }
  $stream = $null; $page = $null
  try {
    $f = $ask.Split([char]9)
    $kind = $f[0]; $calm = $f[1] -eq '1'; $n = [int]$f[2]; $tag = $f[3]; $rect = $f[4]; $full = $f[5] -eq '1'
    $speed = 'Normal'; if ($calm) { $speed = 'BelowNormal' }
    [Diagnostics.Process]::GetCurrentProcess().PriorityClass = $speed
    $bytes = [Convert]::FromBase64String($f[6]); $pages = 1
    if ($kind -eq 'data') {
      $stream = [IO.WindowsRuntimeStreamExtensions]::AsRandomAccessStream((New-Object IO.MemoryStream(,$bytes)))
    } else {
      $path = $utf.GetString($bytes)
      if ($kind -eq 'pdf') {
        $is = $path + (Get-Item -LiteralPath $path).LastWriteTimeUtc.Ticks
        if ($docOf -ne $is) { Open-Doc $path; $docOf = $is }
        $pages = [int]$doc.PageCount
        if ($n -gt $pages) { throw 'bob:gone' }
        $page = $doc.GetPage([uint32]($n - 1))
        $o = [Windows.Data.Pdf.PdfPageRenderOptions]::new()
        $wide = [Math]::Min($most, [Math]::Max(1200, $page.Size.Width * 2.8)); $tall = $wide * $page.Size.Height / $page.Size.Width
        if ($tall -gt 3 * $most) { $wide = $wide * 3 * $most / $tall }
        $o.DestinationWidth = [uint32]$wide
        $stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
        AwaitDone ($page.RenderToStreamAsync($stream, $o))
      } else { $stream = Open-File $path }
    }
    if ($f[7] -eq '1') {
      $out.WriteLine((Points $stream))
    } else {
      $best = Look $stream $rect $tag 'None'; $used = $tag
      # Hardly anything, or nothing that makes sense: it may lie on its side, or be in the letters of another language.
      $sense = Sense $best.lines $tag
      if ($full -and $sense.doubt) {
        # Three others at the most, or with many languages a page on its side would never be turned.
        $more = @(); foreach ($l in $tags) { if ($l -ne $tag -and $more.Count -lt 3) { $more += ,@($l, 'None') } }
        foreach ($way in 'Clockwise90Degrees', 'Clockwise270Degrees', 'Clockwise180Degrees') { $more += ,@($tag, $way) }
        foreach ($m in $more) {
          $r = Look $stream $rect $m[0] $m[1]
          $now = Sense $r.lines $m[0]
          if ($now.score -gt 1.3 * $sense.score + 8) { $best = $r; $used = $m[0]; $sense = $now }
          if (!$sense.doubt) { break }
        }
      }
      $out.WriteLine(('OK', $best.w, $best.h, $best.angle, $used, $pages, $best.turned) -join $tab)
      foreach ($l in $best.lines) { $out.WriteLine($l) }
    }
  } catch { $out.WriteLine((Trouble $_)) }
  try { if ($page) { $page.Dispose() } } catch {}
  if ($docOf -and $kind -eq 'pdf' -and $n -ge $pages) { Free-Doc }
  try { if ($stream) { $stream.Dispose() } } catch {}
  $out.WriteLine('END')
  $out.Flush()
}
`;

module.exports = { script };
