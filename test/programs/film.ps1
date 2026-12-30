# For test/programs/film.js: ffmpeg, and something that really speaks
choco install ffmpeg -y --no-progress --limit-output | Select-Object -Last 3
ffmpeg -version | Select-Object -First 1
Add-Type -AssemblyName System.Speech
New-Item -ItemType Directory -Force test-output | Out-Null
$s = New-Object System.Speech.Synthesis.SpeechSynthesizer
$s.SetOutputToWaveFile("$pwd\test-output\voice.wav", (New-Object System.Speech.AudioFormat.SpeechAudioFormatInfo(44100, 'Sixteen', 'Mono')))
$s.SpeakSsml('<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-US">Hello and welcome to the show. Today we talk about bees.<break time="2500ms"/>She sells sea shells by the sea shore, and sweet honey is very special.<break time="2500ms"/>See you next week.</speak>')
$s.Dispose()
exit 0
