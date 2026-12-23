# 备用方案：WeGame 查不了的时候，从已登录的英雄联盟客户端里读名单上的人的海克斯大乱斗战绩。
# 只读，不改任何游戏文件。这里只管把对局原样取下来，算分和发布都在网页里做，和书签用的是同一套规则。
# 本文件必须存成「UTF-8 带 BOM」：Windows 自带的 PowerShell 5.1 会把没有 BOM 的中文按 GBK 读坏。
$Site   = 'https://catofkili.github.io/aram-board/'
$Data   = $Site.TrimEnd('/') + '-data/data.json'
$Area   = 'HN1'                           # 艾欧尼亚
$Queues = 2400, 2401, 2403, 2405, 2410    # 海克斯大乱斗（2410 是巅峰赛）。不含自定义房间和 2450 经典模式版

Set-Location -LiteralPath $PSScriptRoot
function Quit($msg) { Write-Host $msg; Read-Host '按回车关闭'; exit }

# ---- 找到客户端的本地端口和口令 ----
$proc = Get-CimInstance Win32_Process -Filter "Name='LeagueClientUx.exe'" | Select-Object -First 1
if (-not $proc) { Quit '没找到英雄联盟客户端，请先登录到大厅再运行。' }
if (-not $proc.CommandLine) {
    # 国服客户端以管理员身份运行，普通权限读不到它的启动参数，只能提权重开自己
    $admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]'Administrator')
    if ($admin) { Quit '已是管理员但仍读不到客户端信息，请重启客户端再试。' }
    try { Start-Process powershell -Verb RunAs -ErrorAction Stop -ArgumentList "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" }
    catch { Quit '没有拿到管理员授权，读不到客户端。再运行一次，弹出来时点「是」。' }
    exit
}
$port  = [regex]::Match($proc.CommandLine, '--app-port=(\d+)').Groups[1].Value
$token = [regex]::Match($proc.CommandLine, '--remoting-auth-token=([\w-]+)').Groups[1].Value

# 把客户端的回答存进 lcu.tmp，成功返回 $true。-k：客户端用的是自签证书，且只连本机
function Fetch($path) {
    Start-Sleep -Milliseconds 100         # 客户端也是转头去问腾讯的服务器，别太密
    curl.exe -skf -m 20 --noproxy 127.0.0.1 -u "riot:$token" -o lcu.tmp "https://127.0.0.1:$port$path"
    -not $LASTEXITCODE
}
# 先落盘再按 UTF-8 读，避开 5.1 控制台编码把中文名读坏
function Lcu($path) { if (Fetch $path) { [IO.File]::ReadAllText("$PSScriptRoot/lcu.tmp") | ConvertFrom-Json } }
if (-not (Lcu '/lol-summoner/v1/current-summoner').puuid) { Quit '连不上客户端，请确认已经登录到大厅。' }

# ---- 名单、起始时间、网页上已有的局，都以网页为准，所以这里不用另外维护名单 ----
# 用 WebClient 不用 curl：它会走系统代理。先下到临时文件：下载失败时它会把目标文件清空
try {
    [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
    (New-Object Net.WebClient).DownloadFile("${Data}?$([DateTime]::Now.Ticks)", "$PSScriptRoot/data.tmp")
    Move-Item -Force data.tmp data.json
} catch {
    if (-not (Test-Path data.json)) { Quit "下载不到名单。用浏览器打开 $Data ，把它另存到这个文件夹，再运行一次。" }
    Write-Host '下载不到最新名单，先用上次的。' -ForegroundColor Yellow
}
# 用正则不用 ConvertFrom-Json：5.1 解析超过 2 MB 的 JSON 会报错，对局多了就会碰上
$board = [IO.File]::ReadAllText("$PSScriptRoot/data.json")
$since = [long][regex]::Match($board, '"from":(\d+)').Groups[1].Value
$have  = @{}; foreach ($m in [regex]::Matches($board, '"id":"(\d+)"')) { $have[$m.Groups[1].Value] = 1 }
$list  = @([regex]::Matches($board, '"id":"([^"]*#[^"]*)"') | ForEach-Object { $_.Groups[1].Value })
if (-not $list) { Quit '名单是空的。删掉这个文件夹里的 data.json 再运行一次。' }

# ---- 名字 → puuid。改名后旧名字会查不到，所以沿用上次查到的 ----
$ids = @{}
if (Test-Path puuid.txt) { foreach ($line in [IO.File]::ReadAllLines("$PSScriptRoot/puuid.txt")) { $a, $b = $line -split "`t"; $ids[$a] = $b } }
foreach ($id in $list) {
    $name, $tag = $id -split '#', 2
    $found = Lcu "/lol-summoner/v1/alias/lookup?gameName=$([uri]::EscapeDataString($name))&tagLine=$([uri]::EscapeDataString($tag))"
    if ($found.puuid) { $ids[$id] = $found.puuid }
    if (-not $ids[$id]) { Write-Host "查不到：$id（名字或编号写错，或不在当前登录的大区）" -ForegroundColor Yellow }
}
$players = @($list | Where-Object { $ids[$_] })
if (-not $players) { Quit '名单里的人一个都查不到。请确认登录的是艾欧尼亚。' }
[IO.File]::WriteAllLines("$PSScriptRoot/puuid.txt", [string[]]@($ids.Keys | ForEach-Object { "$_`t$($ids[$_])" }))

# ---- 每个人的战绩列表 ----
$count = @{}; $away = 0    # 对局编号 → 出现在几个人的战绩里；别的大区的局数
foreach ($id in $players) {
    $mine = @{}
    for ($i = 0; $i -lt 200; $i += 50) {
        $page = (Lcu "/lol-match-history/v1/products/lol/$($ids[$id])/matches?begIndex=$i&endIndex=$($i + 49)").games.games
        $new = @($page | Where-Object { $_ -and -not $mine.ContainsKey([string]$_.gameId) })
        if ($new.Count -eq 0) { break }    # 到底了，或者客户端又返回了同一页
        foreach ($g in $new) { $mine[[string]$g.gameId] = $g }
        if (($new | Measure-Object gameCreation -Minimum).Minimum -lt $since) { break }
    }
    Write-Host "${id}：读到 $($mine.Count) 局"
    foreach ($g in $mine.Values) {
        if ($Queues -notcontains $g.queueId -or $g.gameCreation -lt $since) { continue }
        if ($g.platformId -ne $Area) { $away++; continue }
        $count[[string]$g.gameId]++
    }
}
if ($away -and -not $count.Count) { Quit '读到的都是别的大区的局。请登录艾欧尼亚再运行。' }

# ---- 只取没有的对局。五黑局至少会出现在几个人的战绩里，只出现一次的是单排，不用查详情 ----
New-Item -ItemType Directory -Force 对局 | Out-Null
$todo = @($count.Keys | Where-Object { $count[$_] -ge 2 -and -not $have[$_] -and -not (Test-Path "对局/$_.json") })
$n = 0; $failed = 0
foreach ($id in $todo) {
    $n++; Write-Progress -Activity '读取对局详情' -Status "$n / $($todo.Count)" -PercentComplete (100 * $n / $todo.Count)
    if ((Fetch "/lol-match-history/v1/games/$id") -and [IO.File]::ReadAllText("$PSScriptRoot/lcu.tmp").Contains('"participants"')) { Move-Item -Force lcu.tmp "对局/$id.json" }
    else { $failed++ }
}
Remove-Item lcu.tmp -ErrorAction SilentlyContinue
if ($failed) { Write-Host "有 $failed 局没读到，再运行一次会自动补。" -ForegroundColor Yellow }

# ---- 把网页上还没有的局原样拼成一个文件，交给网页算分 ----
$raw = @(Get-ChildItem 对局 -Filter *.json | Where-Object { -not $have[$_.BaseName] } | ForEach-Object { [IO.File]::ReadAllText($_.FullName) })
if (-not $raw) { Quit '没有新的对局，网页已经是最新的。' }
$names = @{}; foreach ($id in $players) { $names[$ids[$id]] = $id }
$out = "$PSScriptRoot$([IO.Path]::DirectorySeparatorChar)海克斯对局.json"
[IO.File]::WriteAllText($out, '{"names":' + (ConvertTo-Json $names -Compress) + ',"games":[' + ($raw -join ',') + ']}')
Set-Clipboard $out
Write-Host "`n取到 $($raw.Count) 局。接下来在打开的网页里点「选文件」，按 Ctrl+V 再回车（文件位置已经复制好了）。" -ForegroundColor Green
Write-Host "网页没有自动打开的话，手动打开 ${Site}install.html"
explorer.exe "${Site}install.html#client"    # 经 explorer 打开，浏览器就不会带着管理员权限运行
Quit ''
