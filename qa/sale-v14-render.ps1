param([string]$SourceFolder = '', [string]$FilePattern = '*-history.docx')
$ErrorActionPreference = 'Stop'
if (!$SourceFolder) { $SourceFolder = (Get-Content 'tmp/sale-v14-verification/latest.json' -Raw | ConvertFrom-Json).outputDirectory }
$root = (Resolve-Path -LiteralPath $SourceFolder).Path
$output = Join-Path $root 'visual'
New-Item -Path $output -ItemType Directory -Force | Out-Null
# A separate hidden Word instance opens only synthetic verification documents.
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$missing = [Type]::Missing
$report = @()
try {
    foreach ($file in (Get-ChildItem -LiteralPath $root -Filter $FilePattern)) {
        $doc = $null
        try {
            $doc = $word.Documents.Open($file.FullName, $false, $true, $false, $missing, $missing, $missing, $missing, $missing, $missing, $missing, $false)
            $doc.Repaginate()
            $pages = $doc.ComputeStatistics(2)
            $doc.ExportAsFixedFormat((Join-Path $output ($file.BaseName + '.pdf')), 17)
            $report += @{ file = $file.Name; pages = $pages; openedInWord = $true }
            Write-Output ($file.Name + ': ' + $pages + ' pages')
        } finally {
            if ($null -ne $doc) { $doc.Close(0); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) }
        }
    }
    $report | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $output 'word-render-report.json')
} finally {
    $word.Quit()
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
