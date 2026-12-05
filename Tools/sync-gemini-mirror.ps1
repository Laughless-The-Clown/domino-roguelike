<#
.SYNOPSIS
    Builds and pushes the orphan `gemini-mirror` branch from HEAD without touching the working tree.

.DESCRIPTION
    Reads tracked text files directly from HEAD via a temporary GIT_INDEX_FILE, creating
    one clean "add file" commit per mirrored file (commit message = repo-relative path),
    topped by a MIRROR_INDEX.md tip commit mapping every path to its exact Mirror Commit SHA.

    Gemini Web's 2-call read loop via GitHub Remote MCP:
      1. get_commit(sha: "gemini-mirror", detail: "full_patch") -> reads MIRROR_INDEX.md
      2. get_commit(sha: "<Mirror Commit SHA>", detail: "full_patch") -> reads full file text
#>
[CmdletBinding()]
param(
    [string]$SourceRef = "HEAD",
    [string]$MirrorBranch = "gemini-mirror",
    [string]$Remote = "origin",
    [int]$MaxFileSizeBytes = 524288,
    [switch]$NoPush
)

Set-StrictMode -Version Latest
$ErrorActionPreference = "Stop"

$repoRoot = (git rev-parse --show-toplevel).Trim()
if ($LASTEXITCODE -ne 0 -or -not $repoRoot) {
    throw "Not inside a Git repository."
}

Push-Location $repoRoot
$prevIndex = $env:GIT_INDEX_FILE
$tempIndex = Join-Path ([System.IO.Path]::GetTempPath()) ("gemini-mirror-index-" + [System.Guid]::NewGuid().ToString("N"))

try {
    $sourceCommit = (git rev-parse $SourceRef).Trim()
    if ($LASTEXITCODE -ne 0) { throw "Could not resolve ref '$SourceRef'." }

    $skipPrefixes = @(
        "Packages/",
        "Library/",
        "Temp/",
        "Logs/",
        "ProjectSettings/",
        "Assets/SerializedUdonPrograms/",
        "node_modules/",
        "_archive/"
    )

    $binaryExtensions = @(
        ".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".ico", ".psd", ".tga", ".tif", ".tiff", ".exr", ".hdr",
        ".wav", ".mp3", ".ogg", ".flac", ".aif", ".aiff", ".mp4", ".mov", ".avi", ".webm",
        ".fbx", ".obj", ".blend", ".blend1", ".glb", ".gltf", ".dae", ".3ds",
        ".zip", ".7z", ".rar", ".tar", ".gz", ".unitypackage",
        ".dll", ".exe", ".so", ".dylib", ".pdb", ".bin", ".dat",
        ".pdf", ".docx", ".xlsx", ".pptx", ".ttf", ".otf", ".woff", ".woff2",
        ".asset", ".prefab", ".unity", ".lighting", ".controller", ".anim", ".mat", ".physicMaterial"
    )

    $treeLines = @(git ls-tree -r -l $sourceCommit)
    if ($LASTEXITCODE -ne 0) { throw "git ls-tree failed." }

    $entries = @()
    foreach ($line in $treeLines) {
        if (-not $line) { continue }
        # Format: "<mode> <type> <object> <size>\t<path>"
        $tabIdx = $line.IndexOf("`t")
        if ($tabIdx -lt 0) { continue }
        $metaPart = $line.Substring(0, $tabIdx).Trim()
        $path = $line.Substring($tabIdx + 1)

        $parts = $metaPart -split "\s+"
        if ($parts.Length -lt 4) { continue }
        $mode = $parts[0]
        $type = $parts[1]
        $blobSha = $parts[2]
        $sizeStr = $parts[3]
        if ($type -ne "blob") { continue }

        $size = 0
        if (-not [int]::TryParse($sizeStr, [ref]$size)) { continue }
        if ($size -gt $MaxFileSizeBytes) { continue }

        if ($path.EndsWith(".meta", [System.StringComparison]::OrdinalIgnoreCase)) { continue }
        if ($path -eq "MIRROR_INDEX.md") { continue }

        $skip = $false
        foreach ($prefix in $skipPrefixes) {
            if ($path.StartsWith($prefix, [System.StringComparison]::OrdinalIgnoreCase)) {
                $skip = $true
                break
            }
        }
        if ($skip) { continue }

        $ext = [System.IO.Path]::GetExtension($path).ToLowerInvariant()
        if ($binaryExtensions -contains $ext) { continue }

        $entries += [PSCustomObject]@{
            Mode    = $mode
            BlobSha = $blobSha
            Size    = $size
            Path    = $path
        }
    }

    $entries = $entries | Sort-Object Path

    $env:GIT_INDEX_FILE = $tempIndex
    if (Test-Path $tempIndex) { Remove-Item $tempIndex -Force }

    $parentSha = $null
    $indexRows = @()

    foreach ($entry in $entries) {
        & git update-index --add --cacheinfo "$($entry.Mode),$($entry.BlobSha),$($entry.Path)"
        if ($LASTEXITCODE -ne 0) { throw "git update-index failed for $($entry.Path)" }

        $treeSha = (git write-tree).Trim()
        if ($LASTEXITCODE -ne 0) { throw "git write-tree failed for $($entry.Path)" }

        if ($parentSha) {
            $commitSha = (git commit-tree $treeSha -p $parentSha -m $entry.Path).Trim()
        } else {
            $commitSha = (git commit-tree $treeSha -m $entry.Path).Trim()
        }
        if ($LASTEXITCODE -ne 0) { throw "git commit-tree failed for $($entry.Path)" }

        $parentSha = $commitSha
        $indexRows += [PSCustomObject]@{
            Path      = $entry.Path
            Size      = $entry.Size
            CommitSha = $commitSha
        }
    }

    $utcNow = (Get-Date).ToUniversalTime().ToString("yyyy-MM-dd HH:mm:ss 'UTC'")
    $md = New-Object System.Text.StringBuilder
    [void]$md.AppendLine("# Gemini Mirror Index")
    [void]$md.AppendLine("")
    [void]$md.AppendLine("- **Source Commit (`main`):** ``$sourceCommit``")
    [void]$md.AppendLine("- **Synced At:** $utcNow")
    [void]$md.AppendLine("- **Mirrored Files:** $($indexRows.Count)")
    [void]$md.AppendLine("")
    [void]$md.AppendLine("To read any file's full verbatim text via GitHub Remote MCP, call ``get_commit(sha: `"<Mirror Commit SHA>`", detail: `"full_patch`")``.")
    [void]$md.AppendLine("")
    [void]$md.AppendLine("| Path | Bytes | Mirror Commit SHA |")
    [void]$md.AppendLine("| :--- | ---: | :--- |")
    foreach ($row in $indexRows) {
        [void]$md.AppendLine("| ``$($row.Path)`` | $($row.Size) | ``$($row.CommitSha)`` |")
    }

    $tempIndexMd = Join-Path ([System.IO.Path]::GetTempPath()) ("MIRROR_INDEX-" + [System.Guid]::NewGuid().ToString("N") + ".md")
    try {
        [System.IO.File]::WriteAllText($tempIndexMd, $md.ToString(), (New-Object System.Text.UTF8Encoding($false)))
        $indexBlobSha = (git hash-object -w $tempIndexMd).Trim()
        if ($LASTEXITCODE -ne 0) { throw "git hash-object failed for MIRROR_INDEX.md" }
    } finally {
        if (Test-Path $tempIndexMd) { Remove-Item $tempIndexMd -Force }
    }

    & git update-index --add --cacheinfo "100644,$indexBlobSha,MIRROR_INDEX.md"
    if ($LASTEXITCODE -ne 0) { throw "git update-index failed for MIRROR_INDEX.md" }

    $tipTreeSha = (git write-tree).Trim()
    if ($LASTEXITCODE -ne 0) { throw "git write-tree failed for MIRROR_INDEX.md" }

    if ($parentSha) {
        $tipCommitSha = (git commit-tree $tipTreeSha -p $parentSha -m "MIRROR_INDEX.md (source: $($sourceCommit.Substring(0, 7)))").Trim()
    } else {
        $tipCommitSha = (git commit-tree $tipTreeSha -m "MIRROR_INDEX.md (source: $($sourceCommit.Substring(0, 7)))").Trim()
    }
    if ($LASTEXITCODE -ne 0) { throw "git commit-tree failed for MIRROR_INDEX.md" }

    & git update-ref "refs/heads/$MirrorBranch" $tipCommitSha
    if ($LASTEXITCODE -ne 0) { throw "git update-ref failed for $MirrorBranch" }

    Write-Host "Updated local branch '$MirrorBranch' -> $tipCommitSha ($($indexRows.Count) files indexed)." -ForegroundColor Green

    if (-not $NoPush) {
        $remotes = @(git remote)
        if ($remotes -contains $Remote) {
            & git push --force $Remote $MirrorBranch
            if ($LASTEXITCODE -ne 0) { throw "git push --force $Remote $MirrorBranch failed." }
            Write-Host "Pushed '$MirrorBranch' to '$Remote'." -ForegroundColor Green
        } else {
            Write-Warning "Remote '$Remote' is not configured; skipped push."
        }
    }
} finally {
    if ($null -eq $prevIndex) {
        Remove-Item Env:GIT_INDEX_FILE -ErrorAction SilentlyContinue
    } else {
        $env:GIT_INDEX_FILE = $prevIndex
    }
    if (Test-Path $tempIndex) {
        Remove-Item $tempIndex -Force -ErrorAction SilentlyContinue
    }
    Pop-Location
}
