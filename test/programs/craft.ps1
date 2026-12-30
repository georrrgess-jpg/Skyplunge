# For test/programs/craft.js: the programs that Bob's tools work with, as people have them.
$e = 'SilentlyContinue'
python -m pip install --quiet --disable-pip-version-check notebook nbconvert ipykernel pandas matplotlib scipy statsmodels openpyxl
foreach ($p in 'blender', 'gimp', 'ffmpeg', 'tectonic', 'miktex') {
  $from = Get-Date
  choco install $p -y --no-progress --limit-output --timeout 900 | Select-Object -Last 2
  Write-Output ("{0}: {1}, {2:N0} s" -f $p, $LASTEXITCODE, ((Get-Date) - $from).TotalSeconds)
}
Get-ChildItem "$env:ProgramFiles\Blender Foundation", "$env:ProgramFiles\GIMP*", "$env:LOCALAPPDATA\Programs\GIMP*", "$env:ProgramFiles\MiKTeX*" -ErrorAction $e | Select-Object FullName
Get-Command python, tectonic, pdflatex, ffmpeg -ErrorAction $e | Select-Object Name, Source
exit 0
