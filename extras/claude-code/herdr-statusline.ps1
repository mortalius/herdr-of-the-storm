# Claude Code status line wrapper for Herdr of the Storm on Windows without WSL: herdr-statusline.sh in
# Windows PowerShell 5.1, so it needs neither Git Bash nor jq. Inside a Herdr terminal it keeps one snapshot per
# terminal, %USERPROFILE%\.cache\herdr-statusline\<HC_TERMINAL_ID>: one JSON line {term, at, out (your status
# line without colors), input (the session fields Claude Code passed in)}. The status bar (hots-status), the hero
# cards and the pins (hots-pins) read it.
#
# statusLine.command in %USERPROFILE%\.claude\settings.json, with "refreshInterval": 5 (forward slashes: under
# Git Bash a backslash is an escape):
#   powershell -NoProfile -ExecutionPolicy Bypass -File C:/Users/<you>/.claude/herdr-statusline.ps1
#   ... herdr-statusline.ps1 powershell -NoProfile -File C:/Users/<you>/.claude/statusline.ps1    yours, shown as it is
#
# #agent-guidance: always update in sync with extras/claude-code/herdr-statusline.sh (same snapshot: path, fields, cleanup age)
# #agent-guidance: always update in sync with mods/hots-status/claude.js (readWindows: the snapshot path it reads)
# #agent-guidance: always update in sync with mods/hots-pins/pins.js (windowsTurns reads input.session_id and input.transcript_path)

$ErrorActionPreference = 'SilentlyContinue'
$utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::InputEncoding = $utf8
[Console]::OutputEncoding = $utf8
$OutputEncoding = $utf8
$in = [Console]::In.ReadToEnd()

# Your status line, given as this script's arguments, gets the same input; its output is shown as it is.
$out = ''
if ($args.Count -gt 0) {
  $rest = @($args | Select-Object -Skip 1)
  $out = (($in | & $args[0] @rest) | Out-String) -replace '\r\n', "`n" -replace '\n+$', ''
}
[Console]::Out.Write($out)

# Outside Herdr there is no terminal id and nothing to keep.
if ($env:HC_TERMINAL_ID -notmatch '^[A-Za-z0-9_-]+$') { exit 0 }
try {
  $dir = Join-Path $HOME '.cache\herdr-statusline'
  [void][IO.Directory]::CreateDirectory($dir)
  $i = $in | ConvertFrom-Json -ErrorAction Stop
  $keep = [ordered]@{}
  foreach ($k in 'session_id', 'transcript_path', 'model', 'workspace', 'cwd', 'cost', 'context_window', 'rate_limits') { $keep[$k] = $i.$k }
  $snap = [ordered]@{
    term = $env:HC_TERMINAL_ID
    at = [DateTimeOffset]::UtcNow.ToUnixTimeSeconds()
    out = $out -replace "$([char]27)\[[0-9;]*m", ''
    input = $keep
  }
  $line = (ConvertTo-Json -InputObject $snap -Compress -Depth 20) + "`n"
  # Write-then-rename: a reader never sees a half-written file.
  $file = Join-Path $dir $env:HC_TERMINAL_ID
  $tmp = Join-Path $dir ".$($env:HC_TERMINAL_ID).$PID.$(Get-Random)"
  [IO.File]::WriteAllText($tmp, $line, $utf8)
  if ([IO.File]::Exists($file)) { [IO.File]::Replace($tmp, $file, $null) } else { [IO.File]::Move($tmp, $file) }
  # Ended terminals leave their snapshot behind: two weeks, as herdr-statusline.sh.
  Get-ChildItem -LiteralPath $dir -File -Force | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-14) } | Remove-Item -Force
} catch {
  if ($tmp) { Remove-Item -LiteralPath $tmp -Force }
}
exit 0
