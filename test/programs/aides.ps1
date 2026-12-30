# Puts the three AI programs for the command line on the test computer as their makers publish them, for test/programs/aides.js.
# Nobody signs in. The second place has blanks and umlauts in its name, as many a user's folder has.
$names = '@anthropic-ai/claude-code', '@openai/codex', '@google/gemini-cli'
npm install -g --no-audit --no-fund $names
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
$home2 = Join-Path $env:RUNNER_TEMP "J$([char]0xF6)rg M$([char]0xFC)ller"
New-Item -ItemType Directory -Force (Join-Path $home2 'AppData\Roaming\npm') | Out-Null
npm install -g --no-audit --no-fund --prefix (Join-Path $home2 'AppData\Roaming\npm') $names
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
# Nothing that is tried here may reach OpenAI, whatever a program does by itself.
Add-Content "$env:SystemRoot\System32\drivers\etc\hosts" "`r`n127.0.0.1 api.openai.com`r`n127.0.0.1 chatgpt.com`r`n127.0.0.1 auth.openai.com`r`n127.0.0.1 ab.chatgpt.com`r`n"
ipconfig /flushdns | Out-Null
exit 0
