# Build only. Profile collection is a separate, manual gameplay session.
[CmdletBinding()]
param(
    [ValidateSet('Release','Instrument','Optimise')]
    [string]$Mode = 'Release',
    [string]$Profile,
    [switch]$Ntc
)
$ErrorActionPreference = 'Stop'
$previous = $env:RUSTFLAGS
Push-Location (Join-Path $PSScriptRoot 'Renderer')
try {
    $options = @('build','--locked','--release','--target','x86_64-pc-windows-msvc','-p','larp')
    $features = @()
    $flags = '-Ctarget-cpu=x86-64-v3'
    if ($Mode -eq 'Instrument') {
        $folder = Join-Path $PWD 'target/pgo'
        New-Item -ItemType Directory -Path $folder -Force | Out-Null
        $flags += " -Cprofile-generate=$folder"
        $features += 'pgo-flush'
        $options += @('--target-dir','target/instrumented')
    } elseif ($Mode -eq 'Optimise') {
        if (!$Profile -or !(Test-Path -LiteralPath $Profile -PathType Leaf)) {
            throw 'Pass the absolute path of a merged LLVM .profdata file with -Profile.'
        }
        $flags += " -Cprofile-use=$((Resolve-Path -LiteralPath $Profile).Path)"
    }
    if ($flags -match '=\S*\s(?!-C)') { throw 'Use profile paths without spaces.' }
    if ($Ntc) {
        if (!$env:VODKA_NTC_SDK_INCLUDE) { throw 'Set VODKA_NTC_SDK_INCLUDE to RTXNTC-Library/include.' }
        $features += 'ntc'
    }
    if ($features.Count) { $options += @('--features',($features -join ',')) }
    $env:RUSTFLAGS = $flags
    cargo @options
    if ($LASTEXITCODE) { throw "Renderer build failed ($LASTEXITCODE)" }
} finally {
    $env:RUSTFLAGS = $previous
    Pop-Location
}
