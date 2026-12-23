// 运行：node test/client.test.mjs，要 pwsh（brew install powershell）。备用方案全流程：
// 假的游戏客户端（自签 HTTPS + 口令，数据用真实的国服对局改造）+ 假网页 → pull.ps1 跑四次 → 网页代码算分
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { createServer as plain } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const here = f => new URL(f, import.meta.url), T = mkdtempSync(join(tmpdir(), 'lcu-')), W = join(T, '桌面 文件夹'), DAY = 864e5, now = Date.now()
mkdirSync(W); cpSync(here('../client/pull.ps1'), join(W, 'pull.ps1'))
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${T}/k`, '-out', `${T}/c`, '-days', '2', '-subj', '/CN=x'], { stdio: 'ignore' })

const raw = JSON.parse(readFileSync(here('client-game.json'), 'utf8')), five = ['p1', 'p2', 'p3', 'p4', 'p5']
const names = { '峡谷 老王#12345': 'p1', '改名哥#1': 'p2', 'べFaker#99': 'p3', '全#88': 'p4', '比迪#77': 'p5', '替补#66': 'p0' }        // 查无此人#0 不在里面
const G = {}
const add = (n, age, o = {}) => {
  const g = structuredClone(raw), id = 9e9 + n; Object.assign(g, { gameId: id, gameCreation: now - age * DAY, queueId: o.queue ?? 2400, platformId: o.area ?? 'HN1' })
  ;(o.five ?? five).forEach((u, i) => { g.participantIdentities[i].player.puuid = u }); if (o.early) g.participants.forEach(p => { p.stats.gameEndedInEarlySurrender = true })
  G[id] = g
}
add(1, 1); add(2, 2, { early: 1 }); add(3, 3, { five: ['p1', 'p2', 'p3', '外1', '外2'] })                 // 有效；重开；队里有外人
add(4, 3, { queue: 450 }); add(5, 40); add(6, 4); add(7, 5, { five: ['p1', 'p2', 'p3', 'p4', 'p0'] })     // 普通大乱斗；太早；第 1 次详情报错；换了一个人
add(8, 5.5); add(9, 5.6, { area: 'HN10' })                                                              // 网页上已经有了；别的大区
for (let i = 0; i < 120; i++) add(100 + i, 6 + i / 100, { five: ['p1', 'a', 'b', 'c', 'd'] })             // 单排 120 局，测翻页，不该查详情
let run = 1; const log = []
const lcu = createServer({ key: readFileSync(`${T}/k`), cert: readFileSync(`${T}/c`) }, (q, r) => {
  const u = new URL(q.url, 'https://x'), send = (code, x) => r.writeHead(code).end(JSON.stringify(x)); log.push([run, u.pathname])
  if (q.headers.authorization !== 'Basic ' + btoa('riot:to_ken-x')) return send(401, {})
  if (u.pathname === '/lol-summoner/v1/current-summoner') return send(200, { puuid: 'p1' })
  if (u.pathname === '/lol-summoner/v1/alias/lookup') {
    const id = u.searchParams.get('gameName') + '#' + u.searchParams.get('tagLine')
    return names[id] && !(run === 2 && id === '改名哥#1') ? send(200, { puuid: names[id] }) : send(404, {})
  }
  const who = u.pathname.match(/products\/lol\/(.+)\/matches/)?.[1]
  if (who) {
    const mine = Object.values(G).filter(g => g.participantIdentities.some(x => x.player.puuid === who)).sort((a, b) => b.gameCreation - a.gameCreation)
    const [b, e] = who === 'p2' ? [0, 49] : [+u.searchParams.get('begIndex'), +u.searchParams.get('endIndex')]        // p2：模拟客户端缓存，永远返回第一页
    return send(200, { games: { games: mine.slice(b, e + 1).map(({ gameId, queueId, gameCreation, platformId }) => ({ gameId, queueId, gameCreation, platformId })) } })
  }
  const id = u.pathname.split('/').pop(); id === '9000000006' && run === 1 ? send(500, {}) : send(200, G[id])
})
const list = [...Object.keys(names), '查无此人#0'].map(id => ({ id, who: id })), board = { from: now - 30 * DAY, to: 0, list, rows: [{ id: '9000000008', t: 1 }] }
let site = true
const web = plain((q, r) => site && q.url.startsWith('/data.json') ? r.end(JSON.stringify(board)) : r.writeHead(503).end())
await Promise.all([lcu, web].map(s => new Promise(ok => s.listen(0, '127.0.0.1', ok))))

// 在 Mac 上顶替几个 Windows 才有的命令，其余原样跑；网址换成假网页
writeFileSync(join(W, 'pull.ps1'), readFileSync(join(W, 'pull.ps1'), 'utf8').replace(/\$Site   = '.*'/, `$$Site   = 'http://127.0.0.1:${web.address().port}/'`))
writeFileSync(join(T, 'run.ps1'), `function Get-CimInstance { [pscustomobject]@{ CommandLine = "LeagueClientUx.exe --app-port=${lcu.address().port} --remoting-auth-token=to_ken-x --app-pid=1" } }
function curl.exe { curl @args }
function explorer.exe { Write-Host "[打开] $args" }
function Set-Clipboard { Write-Host "[复制] $args" }
function Read-Host { }
& '${join(W, 'pull.ps1')}'
`)
const go = n => new Promise(ok => { run = n; let s = ''; const c = spawn('pwsh', ['-NoProfile', '-File', join(T, 'run.ps1')]); c.stdout.on('data', d => { s += d }); c.stderr.on('data', d => { s += d }); c.on('close', () => ok(s)) })
const file = () => JSON.parse(readFileSync(join(W, '海克斯对局.json'), 'utf8')), got = f => f.games.map(g => g.gameId - 9e9).sort((a, b) => a - b)
const detail = n => log.filter(l => l[0] === n && l[1].includes('/v1/games/')).map(l => l[1].slice(-2)).sort()

const one = await go(1), f1 = file(); console.log(one)
assert.deepEqual(got(f1), [1, 2, 3, 7]); assert.deepEqual(detail(1), ['01', '02', '03', '06', '07'])       // 单排、别的模式、太早、别的大区、网页上已有的都不查
assert.match(one, /查不到：查无此人#0/); assert.match(one, /有 1 局没读到/); assert.match(one, /取到 4 局/); assert.match(one, /\[复制\] .*海克斯对局\.json/); assert.match(one, /\[打开\] .*install\.html#client/)
const two = await go(2), f2 = file()
assert.deepEqual(got(f2), [1, 2, 3, 6, 7]); assert.deepEqual(detail(2), ['06']); assert.equal(f2.names.p2, '改名哥#1', '改名后旧名字仍认得')
site = false; const three = await go(3); assert.match(three, /先用上次的/); assert.deepEqual(got(file()), [1, 2, 3, 6, 7]); assert.deepEqual(detail(3), [])
site = true; board.rows = [1, 2, 3, 6, 7, 8].map(n => ({ id: String(9e9 + n), t: 1 })); assert.match(await go(4), /没有新的对局/)
assert.ok(!/Exception|ParserError|CommandNotFound|InvalidOperation/.test(one + two + three), 'PowerShell 不该报错')
assert.ok(!existsSync(join(W, 'lcu.tmp')) && !existsSync(join(W, 'data.tmp')))

// ---- 网页那一半：算分和格式 ----
const js = readFileSync(here('../install.html'), 'utf8').match(/<script>([\s\S]*)<\/script>/)[1].split("document.getElementById('mark').href")[0]
const fromClient = new Function(js + 'return fromClient')(), rows = fromClient(f2, board)
assert.deepEqual(rows.map(r => r.id - 9e9), [1, 6, 7])
const pts = {}; for (const r of rows) for (const p of r.five) pts[p[0]] = (pts[p[0]] ?? 0) + p[3]
assert.deepEqual(pts, { '比迪#77': 6, '改名哥#1': 12, '峡谷 老王#12345': 0, 'べFaker#99': 0, '全#88': 0, '替补#66': 3 })        // 真实对局里 p5 伤害第一，p2 伤害第二又承伤第一
const s = raw.participants[0].stats, me = rows[0].five.find(p => p[0] === '峡谷 老王#12345')
assert.deepEqual(me, ['峡谷 老王#12345', s.totalDamageDealtToChampions, s.totalDamageTaken, 0, '', 51, 27, 17, 20, 28013, 24, 1, 0, null, null, null, 3, [6676, 3094, 3031, 3033, 3072, 126697], [1356, 1391, 1320, 1322]])
assert.ok(rows.every(r => r.sec === 1394 && r.win === true && r.five.every(p => p.length === 19)))
assert.ok(!/外|"p\d"/.test(JSON.stringify(rows)), '名单外的人和 puuid 都不能发出去')
assert.deepEqual(fromClient(f2, { ...board, list: list.filter(p => p.id !== '替补#66') }).map(r => r.id - 9e9), [1, 6], '已经从名单里删掉的人不算')

// ---- 压缩包要和源文件一致；编码不能被编辑器改坏 ----
const zip = execFileSync('python3', ['-c', `import zipfile,sys,json;z=zipfile.ZipFile(sys.argv[1]);print(json.dumps({n.split('/')[1]:z.read(n).hex() for n in z.namelist()}))`, here('../client.zip').pathname.replaceAll('%20', ' ')].map(decodeURIComponent))
for (const [n, hex] of Object.entries(JSON.parse(zip))) assert.equal(readFileSync(here('../client/' + encodeURIComponent(n))).toString('hex'), hex, n + ' 改过了，跑一次 python3 tools/pack.py')
assert.equal(readdirSync(here('../client/')).filter(n => /\.(ps1|cmd|txt)$/.test(n) && n !== 'puuid.txt').length, 3)
assert.equal(readFileSync(here('../client/pull.ps1')).subarray(0, 3).toString('hex'), 'efbbbf', 'pull.ps1 必须带 BOM')
console.log('备用方案全部通过'); process.exit()
