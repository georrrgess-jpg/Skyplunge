# Installs Audacity for test/programs/audio.js: the newest version 3, as version 4 can't be steered. That one is looked at as well.
choco search audacity --exact --all-versions --limit-output | Select-Object -First 12
$done = $false
foreach ($v in '3.7.7', '3.7.6', '3.7.5', '3.7.4', '3.7.3', '3.7.1', '3.6.4') {
  choco install audacity --version $v -y --no-progress --limit-output | Select-Object -Last 4
  if (Test-Path "$env:ProgramFiles\Audacity\Audacity.exe") { $done = $true; break }
}
if (-not $done) { Write-Output 'Audacity 3 could not be installed'; exit 1 }
(Get-Item "$env:ProgramFiles\Audacity\Audacity.exe").VersionInfo.ProductVersion
Get-ChildItem "$env:ProgramFiles\Audacity\modules" | Select-Object -ExpandProperty Name
# Something that really speaks, with long pauses in it
Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force test-output | Out-Null
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SetOutputToWaveFile("$pwd\test-output\voice.wav", (New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, 'Sixteen', 'Mono')))
$s.SpeakSsml('<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">Hello and welcome to the show. Today we talk about bees.<break time="3000ms"/>She sells sea shells by the sea shore, and sweet honey is very special.<break time="3000ms"/>See you next week.</speak>')
$s.Dispose()
exit 0
