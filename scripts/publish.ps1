# Publish dsh-conversation-toolkit-dyb to npm.
# Usage: powershell -ExecutionPolicy Bypass -File scripts\publish.ps1 [-DryRun]
# Messages are ASCII-only so Windows PowerShell 5.1 and pwsh read this file the same way.
param(
    [string]$Registry = "https://registry.npmjs.org",
    [switch]$DryRun,
    [switch]$SkipGitCheck
)

$ErrorActionPreference = "Stop"
$packageDir = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
Push-Location $packageDir
try {
    Write-Host "==> package dir: $packageDir"

    # 1. placeholders and required files
    $manifestText = Get-Content "package.json" -Raw -Encoding utf8
    if ($manifestText -match "<OWNER>") {
        throw "package.json still contains the <OWNER> placeholder: set repository/homepage/bugs to your real GitHub URLs first (PUBLISH.md step 0)."
    }
    if (-not (Test-Path "LICENSE")) { throw "LICENSE is missing." }
    $manifest = $manifestText | ConvertFrom-Json
    if ($manifest.private -eq $true) { throw "package.json is still private: true; npm refuses to publish it." }
    if (-not $manifest.dsh.bundle.patch) { throw "package.json has no dsh.bundle.patch; DSH will not treat it as a bundle." }
    if (-not (Test-Path "client.js")) { throw "client.js is missing." }
    Write-Host "==> metadata ok: $($manifest.name)@$($manifest.version)"

    # 2. git state (optional)
    if (-not $SkipGitCheck) {
        if (Test-Path ".git") {
            $dirty = git status --porcelain
            if ($dirty) { Write-Warning "uncommitted changes:"; $dirty | Write-Host }
            else { Write-Host "==> git working tree clean" }
        } else {
            Write-Warning "not a git repository: see PUBLISH.md step 3; the directory sites rely on the repo and the dsh-plugin topic."
        }
    }

    # 3. tarball self-check
    Write-Host "==> npm pack --dry-run"
    npm pack --dry-run
    if ($LASTEXITCODE -ne 0) { throw "npm pack --dry-run failed." }

    # 4. login state
    Write-Host "==> npm whoami --registry $Registry"
    $who = npm whoami --registry $Registry
    if ($LASTEXITCODE -ne 0) {
        throw "not logged in: run 'npm login --registry $Registry' first."
    }
    Write-Host "==> logged in as $who"

    # 5. publish
    if ($DryRun) {
        Write-Host "==> -DryRun: skipping npm publish"
    } else {
        Write-Host "==> npm publish --registry $Registry"
        npm publish --registry $Registry
        if ($LASTEXITCODE -ne 0) { throw "npm publish failed (see the npm output above)." }
    }

    # 6. read back
    if (-not $DryRun) {
        Start-Sleep -Seconds 3
        $published = npm view $manifest.name version --registry $Registry
        Write-Host "==> registry latest: $published"
        if ($published -ne $manifest.version) {
            Write-Warning "registry version differs from the local one; CDN lag is common, run 'npm view' again in a minute."
        }
        Write-Host ""
        Write-Host "Next:"
        Write-Host "  1) add the 'dsh-plugin' topic to the GitHub repository"
        Write-Host "  2) dsh plugin --profile web add $($manifest.name) --registry $Registry"
        Write-Host "  3) refresh the page and open Settings > General to confirm the 'dsh-conversation-toolkit-dyb' row"
    }
} finally {
    Pop-Location
}
