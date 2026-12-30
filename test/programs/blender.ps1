# The newest Blender, as most people have it.
choco install blender -y --no-progress --timeout 1200
if ($LASTEXITCODE -ne 0) { choco install blender -y --no-progress --timeout 1200 }
Get-ChildItem "$env:ProgramFiles\Blender Foundation" -ErrorAction SilentlyContinue | Select-Object Name
exit 0
