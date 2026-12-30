# Puts VS Code and Git on the test computer, for test/programs/code.js.
choco install vscode git -y --no-progress
if ($LASTEXITCODE -notin 0, 1641, 3010) { exit $LASTEXITCODE }
exit 0
