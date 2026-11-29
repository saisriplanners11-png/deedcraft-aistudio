$ErrorActionPreference = 'Stop'
$report = Get-Content 'notes/staged-template-migration/stage-2/validation.json' -Raw | ConvertFrom-Json
$root = (Resolve-Path $report.outputDirectory).Path
$output = Join-Path $root 'visual'
New-Item -Path $output -ItemType Directory -Force | Out-Null
# Use a separate hidden instance; never attach to or close a user's documents.
$word = New-Object -ComObject Word.Application
$word.Visible = $false
$word.DisplayAlerts = 0
$missing = [Type]::Missing
try {
    $files = Get-ChildItem -LiteralPath $root -Filter '*.docx' | Where-Object Name -ne 'candidate-source.docx'
    foreach ($file in $files) {
        $doc = $null
        try {
            Write-Output ('Opening ' + $file.Name)
            $doc = $word.Documents.Open($file.FullName, $false, $true, $false, $missing, $missing, $missing, $missing, $missing, $missing, $missing, $false)
            $doc.ExportAsFixedFormat((Join-Path $output ($file.BaseName + '.pdf')), 17)
            Write-Output $file.Name
        } finally {
            if ($null -ne $doc) { $doc.Close(0); [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($doc) }
        }
    }
} finally {
    $word.Quit()
    [void][System.Runtime.InteropServices.Marshal]::ReleaseComObject($word)
}
