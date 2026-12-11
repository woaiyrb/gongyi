param([Parameter(Mandatory=$true)][string]$DocumentPath)
$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)
$word = $null
$document = $null
try {
    # A separate, invisible instance never saves the original or runs its macros.
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $word.AutomationSecurity = 3
    $document = $word.Documents.Open([IO.Path]::GetFullPath($DocumentPath), $false, $true, $false, 'workbench-no-password')
    if ($document.ComputeStatistics(2) -gt 40) { throw 'DOC_TOO_MANY_PAGES' }
    $range = $document.Content
    $range.TextRetrievalMode.IncludeHiddenText = $false
    $range.TextRetrievalMode.IncludeFieldCodes = $false
    [Console]::Write($range.Text.Replace([char]13, [char]10).Replace([char]7, [char]10))
} finally {
    if ($null -ne $document) {
        try { $document.Close(0) } catch { }
        try { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($document) } catch { }
    }
    if ($null -ne $word) {
        try { $word.Quit(0) } catch { }
        try { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($word) } catch { }
    }
}
