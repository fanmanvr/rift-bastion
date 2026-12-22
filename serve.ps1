param([int]$Port = 5173)

$ErrorActionPreference = 'Stop'
$Root = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$Listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Any, $Port)
$MimeTypes = @{
  '.html' = 'text/html; charset=utf-8'; '.css' = 'text/css; charset=utf-8'
  '.js' = 'text/javascript; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.svg' = 'image/svg+xml'; '.png' = 'image/png'; '.ico' = 'image/x-icon'
}

try {
  $Listener.Start()
  Write-Host "Rift Bastion is serving from $Root on http://localhost:$Port"
  Write-Host 'Quest users can open the computer LAN address on the same Wi-Fi. Immersive WebXR requires HTTPS.'
  while ($true) {
    $Client = $Listener.AcceptTcpClient()
    try {
      $Stream = $Client.GetStream()
      $Reader = [System.IO.StreamReader]::new($Stream, [System.Text.Encoding]::ASCII, $false, 1024, $true)
      $Request = $Reader.ReadLine()
      while (($Header = $Reader.ReadLine()) -and $Header.Length -gt 0) { }
      $Status = '200 OK'
      $Body = [byte[]]@()
      $ContentType = 'text/plain; charset=utf-8'
      if ($Request -match '^GET\s+([^\s?]+)') {
        $Relative = [System.Uri]::UnescapeDataString($Matches[1]).TrimStart('/')
        if ([string]::IsNullOrWhiteSpace($Relative)) { $Relative = 'index.html' }
        $Path = [System.IO.Path]::GetFullPath((Join-Path $Root $Relative))
        $RootPrefix = $Root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
        if (($Path.Equals($Root, [System.StringComparison]::OrdinalIgnoreCase) -or $Path.StartsWith($RootPrefix, [System.StringComparison]::OrdinalIgnoreCase)) -and (Test-Path -LiteralPath $Path -PathType Leaf)) {
          $Body = [System.IO.File]::ReadAllBytes($Path)
          $Extension = [System.IO.Path]::GetExtension($Path).ToLowerInvariant()
          if ($MimeTypes.ContainsKey($Extension)) { $ContentType = $MimeTypes[$Extension] } else { $ContentType = 'application/octet-stream' }
        } else {
          $Status = '404 Not Found'
          $Body = [System.Text.Encoding]::UTF8.GetBytes('Not found')
        }
      } else {
        $Status = '405 Method Not Allowed'
        $Body = [System.Text.Encoding]::UTF8.GetBytes('Method not allowed')
      }
      $HeaderText = "HTTP/1.1 $Status`r`nContent-Type: $ContentType`r`nContent-Length: $($Body.Length)`r`nCache-Control: no-cache`r`nConnection: close`r`nAccess-Control-Allow-Origin: *`r`n`r`n"
      $HeaderBytes = [System.Text.Encoding]::ASCII.GetBytes($HeaderText)
      $Stream.Write($HeaderBytes, 0, $HeaderBytes.Length)
      if ($Body.Length -gt 0) { $Stream.Write($Body, 0, $Body.Length) }
      $Stream.Flush()
    } catch {
      Write-Warning $_.Exception.Message
    } finally {
      if ($Stream) { $Stream.Dispose() }
      $Client.Dispose()
    }
  }
} finally {
  $Listener.Stop()
}
