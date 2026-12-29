# Parameters (base, edge, digest) supplied by the local test launcher.
$file=Join-Path $base 'lesson.html'
if((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $digest){throw 'Package digest mismatch'}
$profile=Join-Path $base 'edge-data'
$argsList=@('--headless=new','--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-sync','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--enable-gpu',('--user-data-dir="'+$profile+'"'),'about:blank')
$app=Start-Process -FilePath $edge -ArgumentList $argsList -PassThru -RedirectStandardOutput (Join-Path $base 'out.txt') -RedirectStandardError (Join-Path $base 'err.txt')
try{
  $portFile=Join-Path $profile 'DevToolsActivePort'
  for($i=0;$i -lt 120;$i++){
    if(Test-Path -LiteralPath $portFile){break}
    Start-Sleep -Milliseconds 150
  }
  if(!(Test-Path $portFile)){
    [Console]::WriteLine("error running="+(!$app.HasExited)+" profile="+(Test-Path $profile))
    Get-Content (Join-Path $base 'err.txt') -Tail 4 | Where-Object {$_ -notmatch 'ws:'} | ForEach-Object {[Console]::WriteLine('error '+$_)}
    throw 'No active endpoint'
  }
  $port=Get-Content -LiteralPath $portFile -TotalCount 1
  [Console]::WriteLine("ready $port")
  $name=Split-Path $base -Leaf
  $sample=0
  $ids=@($app.Id)
  while(!$app.WaitForExit(350)){
    if($measure){
      if($sample%10 -eq 0){
        $ids=@(Get-CimInstance Win32_Process -Filter "Name='msedge.exe' AND CommandLine LIKE '%$name%'" | Select-Object -ExpandProperty ProcessId)
      }
      $data=Get-Process -Id $ids -ErrorAction SilentlyContinue
      $size=($data|Measure-Object WorkingSet64 -Sum).Sum
      $private=($data|Measure-Object PrivateMemorySize64 -Sum).Sum
      [Console]::WriteLine("memory $sample $size $private")
    }
    if(!$measure -and $sample%45 -eq 0){ [Console]::WriteLine('running') }
    $sample++
    if($sample -gt 4600){break}
  }
}finally{
  if(!$app.HasExited -and !$app.WaitForExit(3200)){Stop-Process -InputObject $app -ErrorAction SilentlyContinue}
  if($app.WaitForExit(3000)){
    for($i=0;$i -lt 4;$i++){
      try {Remove-Item -LiteralPath $base -Recurse -Force -ErrorAction Stop;break}
      catch {Start-Sleep -Milliseconds 235}
    }
  }
}
