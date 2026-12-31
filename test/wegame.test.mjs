// 运行：node test/wegame.test.mjs。假的 WeGame、假的 GitHub（同域名、自签证书）+ 无头 Chrome：
// 点书签 → 更新三次 → 备份恢复 → 触发人机验证 → 发布到网页（没有钥匙、钥匙失效、成功）→ 核对网页 → 新人第一次更新 → 备用方案
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const T = mkdtempSync(join(tmpdir(), 'hex-')), DAY = 864e5, now = Date.now()
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${T}/k`, '-out', `${T}/c`, '-days', '2', '-subj', '/CN=x'], { stdio: 'ignore' })
const PORT = 20000 + Math.floor(Math.random() * 9000), SITE = 'https://someone.github.io/board/', KEY = 'github_pat_test1'

// 假 GitHub：仓库里的 data.json 和它的 sha。Pages 直接读同一份
const week = new Date(now - 7 * DAY).setHours(0, 0, 0, 0)
const versions = new Map()         // 提交编号 → 当时的内容
const repo = { log: [], text: JSON.stringify({ from: week, to: 0, list: [{ id: '甲#1001', who: '甲#1001' }], rows: [], updated: 0 }), sha: 'sha0', puts: [], conflict: false }
const asked = []                   // 问了 GitHub 几次
const github = (q, body, r) => {
  const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
  const send = (code, x) => r.writeHead(code, head).end(typeof x === 'string' ? x : JSON.stringify(x))
  if (q.method === 'OPTIONS') return send(204, '')
  const [path, query] = q.url.split('?')
  if (path === '/repos/someone/board-data/commits') return send(200, repo.log)
  assert.equal(path, '/repos/someone/board-data/contents/data.json')
  if (q.headers.authorization !== 'Bearer ' + KEY) return send(q.headers.authorization === 'Bearer github_pat_readonly' ? 403 : 401, {})
  if (q.method === 'GET') return send(200, /raw/.test(q.headers.accept) ? versions.get(new URLSearchParams(query).get('ref')) ?? repo.text : { sha: repo.sha })
  const b = JSON.parse(body); if (repo.conflict || b.sha !== repo.sha) { if (repo.conflict > 0 && repo.conflict !== true) repo.conflict--; return send(409, {}) }      // true：一直撞；数字：撞几次
  repo.text = Buffer.from(b.content, 'base64').toString(); repo.sha = 'sha' + repo.puts.push(repo.text)
  const ref = 'commit' + (repo.log.length + 1); versions.set(ref, repo.text); repo.log.unshift({ sha: ref, parents: [{ sha: repo.log[0]?.sha ?? 'commit0' }], commit: { message: b.message, committer: { date: new Date().toISOString() } } }); if (repo.mute) { repo.mute = false; return }; send(200, {})
}
const html = readFileSync(new URL('../install.html', import.meta.url), 'utf8')
// 书签的地址：照安装页那样拼出来
const mark = new Function('WG', 'SITE', html.match(/const start = [\s\S]*?\n}\n/)[0] + 'return ' + html.match(/\$\('mark'\)\.href = (.*)/)[1])('https://www.wegame.com.cn/helper/lol/v2/index.html', SITE)

// 甲乙丙丁戊己 在白名单。乙：搜索永远报错；丙：隐藏战绩；丁：第 2 次起搜不到（改名）；庚：查无此人
const id = n => ({ 甲: '甲#1001', 乙: '乙 乙#1002', 丙: '丙#1003', 丁: '丁#1004', 戊: 'べ戊#1005', 己: '己#1006' }[n] ?? `${n}#9`)
let run = 0, hiccup = true, slow = 0; const log = []
const G = {}
const add = (gid, age, five, o = {}) => { G[gid] = { gid, t: now - age * DAY, queue: 2400, early: 0, size: 5, five, vals: [[9, 1], [8, 2], [7, 3], [6, 4], [5, 5]], foe: [...'ABCDE'], ...o } }
add('1', 1, [...'甲乙丙丁戊'])                                   // 甲+3 乙+2 戊+2
add('2', 1.1, [...'甲乙丙丁戊'], { early: 1 })                    // 重开
add('3', 1.2, [...'甲乙丙丁外'])                                 // 队里有外人
add('4', 1.3, [...'甲乙丙丁戊'], { queue: 450 })                  // 普通大乱斗
add('5', 1.4, [...'甲外人路过'], { size: 1 })                     // 单排，不该查详情
add('6', 1.5, [...'甲乙丙丁戊'], { vals: [[9, 9], [8, 1], [8, 2], [1, 3], [0, 4]] })  // 甲 5 分；乙丙并列第二各 +2。第 1 次详情报错
add('7', 1.6, [...'甲乙丙丁己'], { leaver: 1 })                   // 有人挂机，照算：甲+3 乙+2 己+2
for (let i = 0; i < 25; i++) add('5' + (10 + i), 2 + i / 10, [...'甲外人路过'], { size: 1 })   // 翻页
add('8', 30, [...'甲乙丙丁戊'])                                  // 太早
const reply = (fn, b) => {
  const ok = x => ({ result: { error_code: 0 }, ...x }), err = c => ({ result: { error_code: c } })
  if (run === 3) return err(8000102)
  if (run === 4) return err(8000022)
  if (fn === 'SearchPlayer') {
    const n = [...'甲乙丙丁戊己'].find(n => id(n) === b.nickname)
    if (n === '乙') return err(8228001)
    if (!n || (n === '丁' && run > 1)) return err(8000004)
    return ok({ players: [{ area: 14, tag_num: +id(n).split('#')[1], openid: 'wrong-area' }, { area: 1, tag_num: +id(n).split('#')[1], openid: 'o' + n }] })
  }
  if (fn === 'GetBattleList') {
    assert.equal(b.count, 10); if (b.id === 'o丙') return err(8000021)
    if (run === 60 && b.id === 'o戊') return err(8000022)          // 从头普查查到一半要验证
    if (b.id === 'o甲' && b.offset === 10 && hiccup) { hiccup = false; return null }        // 网络抖一下，应自动重试
    const mine = Object.values(G).filter(g => g.five.some(n => 'o' + n === b.id)).sort((x, y) => y.t - x.t)
    return ok({ battles: mine.slice(b.offset, b.offset + 10).map(g => ({ game_id: g.gid, game_start_time: String(g.t), game_queue_id: g.queue, was_early_surrender: g.early, team_made_size: g.size })) })
  }
  const g = G[b.game_id]; if (!g) return err(8000004)
  if (g.gid === '6' && run === 1) return err(8000002)
  const side = (names, team, v) => names.map((n, i) => ({ openid: 'o' + n, tagName: encodeURIComponent(id(n)), teamId: team, win: g.leaver ? 'LeaverFail' : 'Win', totalDamageToChampions: v[i][0], totalDamageTaken: v[i][1],
    championId: 100 + i, championsKilled: 10 + i, numDeaths: i, assists: 20 - i, goldEarned: 15000 + i, timeCcingOthers: 30 + i, quadraKills: 0, pentaKills: i === 0 ? 1 : 0, battleHonour: { isMvp: i === 0 ? 1 : 0, isSvp: 0 },
    totalHealthToMate: 0, totalTimeSpentDead: 60 + i, turretsKilled: 1, item0: i === 0 ? 4645 : 0, item1: 3020, item2: 0, item6: 220013, playerAugment1: 1310, playerAugment2: i === 1 ? 1311 : 0 }))
  return ok({ battle_detail: { game_start_time: String(g.t), game_queue_id: String(g.queue), was_early_surrender: String(g.early), game_time_played: 1200, player_details: [...side(g.five, 200, g.vals), ...side(g.foe, 100, g.vals)] } })
}
// 页面里的操作：点书签链接 → 填白名单 → 点更新，三次；把看到的东西送回来
const driver = `
Math.random = () => .9        // 不抽中「多看一天」，要测它的时候再改
const st = setTimeout; window.setTimeout = (f, ms) => st(f, ms / 100)
const send = (p, x) => fetch(p, { method: 'POST', body: JSON.stringify(x) })
onunhandledrejection = e => send('/error', String(e.reason?.stack ?? e.reason))
onerror = m => send('/error', String(m))
// 假的 WeGame 登录组件。mode：close 本人关掉，ok 扫码成功，stuck 扫了还是没登录，expired 没真退出、能恢复
let mode = 'close', boxes = 0, seen; window.WeGameLogin = {
  isLogin: () => mode === 'expired', checkLogin: async () => { await send('/run', 99) },
  createWeGameLogin: () => { boxes++; seen = document.getElementById('hex-board').style.display; const on = {}; st(async () => { if (mode === 'ok') await send('/run', 99); mode === 'close' ? on.show({ visible: false }) : on.success() }, 50); return { on: (k, f) => { on[k] = f }, destroy() {} } },
}
onload = async () => {
  const a = document.createElement('a'); a.href = await (await fetch('/mark')).text(); document.body.append(a)
  const $ = x => document.getElementById('hex-board').shadowRoot.getElementById(x), out = []
  const names = '甲＃1001\\r\\n乙 乙#1002＝小乙\\n丙#1003\\n 丁#1004 \\n\\u2066べ戊#1005\\u2069\\n己#1006\\n庚#77\\n已#1006'
  const until = async f => { for (let i = 0; i < 100; i++) { try { if (f()) return } catch {} await new Promise(r => st(r, 50)) } throw Error('等不到 ' + f) }
  // 点书签，等记分板开好。ran：装作刚查过，不让它自动开始
  const click = async (auto) => { if (!auto) localStorage['hex.ran'] = Date.now(); else delete localStorage['hex.ran']; document.getElementById('hex-board')?.remove(); a.click(); await until(() => $('count').textContent && !window.hexBusy && !$('update').hidden) }
  for (let i = 1; i <= 3; i++) {
    await send('/run', i); await click()
    if (i === 1) { out.push({ n: $('count').textContent, from: +new Date($('from').value) }); $('list').value = names; $('list').onchange() }
    if (i === 2) {   // 装作 1 号局是旧版书签存的：没有趣味数据，这次更新要补上
      const g = JSON.parse(localStorage['hex.games']); g[1].ps.forEach(p => delete p.x); delete g[1].sec; localStorage['hex.games'] = JSON.stringify(g)
      await click()
    }
    if (i > 1) { $('list').value = names; $('list').onchange() }
    await $('update').onclick()
    out.push({ login: $('login').hidden, say: $('say').textContent + '\\n' + $('notes').textContent, note: $('note').textContent, rank: [...$('rank').rows].slice(1).map(r => [...r.cells].map(c => c.textContent)), games: $('games').rows.length - 1, boards: document.querySelectorAll('#hex-board').length })
  }
  const sign = {}
  for (mode of ['ok', 'stuck', 'expired']) {
    boxes = 0; seen = null; await send('/run', 3); await $('update').onclick()
    sign[mode] = { boxes, seen, after: document.getElementById('hex-board').style.display, login: !$('login').hidden, say: $('say').textContent }
  }
  mode = 'close'; out.at(-1).sign = sign
  // 备份 → 清空浏览器数据 → 重开 → 从文件恢复
  const rows = () => [...$('rank').rows].slice(1).map(r => r.textContent)
  const before = rows(); let blob; const make = URL.createObjectURL; URL.createObjectURL = b => make.call(URL, blob = b)
  const tap = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = () => {}      // 别真的下载：每跑一次测试就往人家的下载文件夹里丢一个文件
  $('backup').onclick(); HTMLAnchorElement.prototype.click = tap; localStorage.clear(); await click(); $('list').value = names; $('list').onchange()
  const empty = rows().length, dt = new DataTransfer(); dt.items.add(new File([blob], 'b.json')); $('file').files = dt.files
  await $('file').onchange(); const after = rows(), said = $('say').textContent
  const dt2 = new DataTransfer(); dt2.items.add(new File(['乱写的'], 'x.json')); $('file').files = dt2.files; await $('file').onchange()
  out.push({ before, empty, after, said, junk: $('say').textContent, kept: rows() })
  // 人机验证：说清楚、露出「去验证」；本人验证完，点「重新查」马上能接着查，不用等
  await send('/run', 4); await click(true); $('list').value = names; $('list').onchange(); const v1 = $('say').textContent, shown = !$('verify').hidden; let went; const real = window.open; window.open = u => { went = u }; $('verify').onclick(); window.open = real; await send('/run', 5); await $('update').onclick()
  out.push({ v1, shown, went, still: !$('verify').hidden, v2: $('say').textContent, publish: !$('publish').hidden })
  $('from').value = new Date(Date.now() - 3 * 864e5).toLocaleDateString('sv') + 'T18:00'; $('from').onchange(); $('publish').onclick()
  await send('/done', out)
}`
const out = await new Promise((resolve, reject) => {
  const s = createServer({ key: readFileSync(`${T}/k`), cert: readFileSync(`${T}/c`) }, async (q, r) => {
    let body = ''; for await (const c of q) body += c
    if (q.headers.host === 'api.github.com') { asked.push(q.method); return github(q, body, r) }
    if (q.url==='/board/year/lucky.json?v=4') return r.end(readFileSync(new URL('../year/lucky.json',import.meta.url)))
    if (q.url.startsWith('/board/finale.')) q.url = q.url.split('?')[0]
    if (/^\/board\/year\/[a-z]+\.(webp|png)$/.test(q.url)) return r.setHeader('Content-Type',q.url.endsWith('png')?'image/png':'image/webp').end(readFileSync(new URL('..' + q.url.slice(6), import.meta.url)))
    if (q.url === '/board/finale.css' || q.url === '/board/trophy.svg') return r.setHeader('Content-Type', q.url.endsWith('css') ? 'text/css' : 'image/svg+xml').end(readFileSync(new URL('..' + q.url.slice(6), import.meta.url)))
    if (['/board/replay.js', '/board/hex.js', '/board/finale.js'].includes(q.url)) return r.setHeader('Content-Type', 'text/javascript; charset=utf-8').end(readFileSync(new URL('..' + q.url.slice(6), import.meta.url)))
    if (q.url === '/board/store.js') return r.setHeader('Content-Type', 'text/javascript; charset=utf-8').end(readFileSync(new URL('../store.js', import.meta.url)))
    if (q.url === '/board-data/key.txt') return repo.key ? r.end(repo.key + '\n') : r.writeHead(404).end('<h1>404</h1>')
    if (q.url === '/board-data/data.json') await new Promise(r => setTimeout(r, slow))
    if (q.url.startsWith('/board/hex.js') || q.url === '/board-data/data.json') return r.writeHead(200, { 'Access-Control-Allow-Origin': '*', 'Content-Type': q.url.includes('.js?') || q.url.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'application/json' }).end(q.url.includes('hex.js') ? readFileSync(new URL('../hex.js', import.meta.url)) : repo.cdn ?? repo.text)
    if (q.headers.host === 'someone.github.io' && q.url.startsWith('/board/install.html')) return r.setHeader('Content-Type', 'text/html; charset=utf-8').end(html)
    if (q.headers.host === 'someone.github.io') return q.url.split('?')[0] === '/board/' ? r.setHeader('Content-Type', 'text/html; charset=utf-8').end(readFileSync(new URL('../index.html', import.meta.url)))  : q.url === '/board/names.json' ? r.end(readFileSync(new URL('../names.json', import.meta.url))) : r.writeHead(404).end()
    if (q.url.startsWith('/helper/')) return r.setHeader('Content-Type', 'text/html; charset=utf-8').end(`<!doctype html><body><script>${driver}</script>`)
    if (q.url === '/mark') return r.end(mark)
    if (q.url === '/error') { r.end('0'); return reject(Error(JSON.parse(body))) }
    if (q.url === '/run') { run = JSON.parse(body); return r.end('0') }
    if (q.url === '/done') { r.end('0'); return resolve(JSON.parse(body)) }
    if (!q.url.startsWith('/api/')) return r.writeHead(404).end()
    const fn = q.url.split('/').pop(), b = JSON.parse(body); log.push([run, fn, b.game_id ?? b.id ?? b.nickname])
    const x = reply(fn, b); x ? r.end(JSON.stringify(x)) : q.socket.destroy()
  }).listen(0, '127.0.0.1', () => {
    const c = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', '--no-first-run', '--no-proxy-server', `--user-data-dir=${T}/p`, '--ignore-certificate-errors',
      `--host-resolver-rules=${['www.wegame.com.cn', 'someone.github.io', 'api.github.com', 'game.gtimg.cn'].map(h => `MAP ${h}:443 127.0.0.1:${s.address().port}`)}`, '--disable-popup-blocking', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', `--remote-debugging-port=${PORT + 1}`, 'https://www.wegame.com.cn/helper/lol/v2/index.html'], { stdio: 'ignore' })
    const t = setTimeout(() => reject(Error('超时，最后的请求：' + JSON.stringify(log.slice(-3)))), 20000)
    process.on('exit', () => c.kill())
    const end = f => v => { clearTimeout(t); f(v) }
    resolve = end(resolve); reject = end(reject)
  })
})
console.dir(out, { depth: null, breakLength: 160 })
const n = (r, fn, x) => log.filter(l => l[0] === r && l[1] === fn && (!x || l[2] === x)).length
const pts = o => Object.fromEntries(o.rank.map(r => [r[1], +r[2]]))
const [first, a, b, c, d, e] = out
assert.equal(first.n, '1'); assert.equal(first.from, week, '名单和起始时间来自网页')
// 第 1 次：6 号详情失败；乙靠队友记录认出来；丙隐藏也照算
assert.deepEqual(pts(a), { '甲#1001': 6, 小乙: 4, 'べ戊#1005': 2, '己#1006': 2, '丙#1003': 0, '丁#1004': 0 })
assert.match(a.note, /有效 2 局。未计入：重开 1 局，队里有非白名单的人 1 局/)
assert.match(a.say, /丙#1003 隐藏了战绩/); assert.match(a.say, /查不到：庚#77（名字或编号不对/); assert.match(a.say, /查不到：已#1006（真名是不是 己#1006？/); assert.match(a.say, /有 1 局没读到，等一会儿点「重新查」/); assert.match(a.say, /有 2 局还没发布。点「发布到网页」/)
assert.equal(n(1, 'GetBattleDetail', '2') + n(1, 'GetBattleDetail', '4') + n(1, 'GetBattleDetail', '510'), 0)
// 第 2 次：补上 6 号，丁改名仍认得，已有的不重复查
assert.deepEqual(pts(b), { '甲#1001': 11, 小乙: 6, '丙#1003': 2, 'べ戊#1005': 2, '己#1006': 2, '丁#1004': 0 })
assert.equal(n(2, 'GetBattleDetail'), 2); assert.equal(n(2, 'GetBattleDetail', '1'), 1);   // 6 号重查，1 号补趣味数据
 assert.match(b.note, /有效 3 局/); assert.equal(b.boards, 1)
// 第 3 次：登录过期 → 说清楚，已有数据不丢
assert.match(c.say, /没登录或登录过期/); assert.deepEqual([a.login, c.login], [true, false], '登录过期时才露出「去首页登录」'); assert.deepEqual(c.rank, b.rank)
// 没登录：弹 WeGame 自己的登录框（我们的页面让开），登录好了自己接着查；过期的静默恢复，不弹；登录了还不行也只弹一次
for (const [k, boxes, seen, login] of [['ok', 1, 'none', false], ['stuck', 1, 'none', true], ['expired', 0, null, false]]) {
  const x = c.sign[k]; assert.deepEqual([x.boxes, x.seen, x.after, x.login], [boxes, seen, '', login], k); assert.equal(/没登录/.test(x.say), login, k + x.say)
}
assert.equal(d.empty, 0); assert.deepEqual(d.after, d.before); assert.equal(d.before.length, 6); assert.match(d.said, /^已恢复。\n有 3 局还没发布/)
assert.match(d.junk, /不是记分备份/); assert.deepEqual(d.kept, d.before)
assert.match(e.v1, /先过一次人机验证.*不用等/); assert.match(e.v1, /第 1 次请求被拦，正在读战绩列表/); assert.ok(e.shown); assert.match(e.went, /#\/life\/history$/); assert.equal(log.filter(l => l[0] === 4).length, 1, '要验证就停，不硬查'); assert.equal(e.still, false); assert.doesNotMatch(e.v2, /验证|等/); assert.ok(log.filter(l => l[0] === 5).length > 1); assert.ok(e.publish)

// ---- 发布到网页：用调试协议操作弹出来的排行榜页 ----
const wait = async (f, what) => { for (let i = 0; i < 50; i++) { const x = await f(); if (x) return x; await new Promise(r => setTimeout(r, 100)) } throw Error('等不到：' + what) }
const connect = async url => {
  const tab = await wait(async () => (await (await fetch(`http://127.0.0.1:${PORT + 1}/json`)).json()).find(t => t.type === 'page' && t.url.startsWith(url)), url)
  const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r }); let seq = 0
  return expression => new Promise((ok, no) => { const id = ++seq; const h = m => { const d = JSON.parse(m.data); if (d.id !== id) return; ws.removeEventListener('message', h); d.error || d.result.exceptionDetails ? no(Error(expression.slice(0, 200) + JSON.stringify(d.error ?? d.result.exceptionDetails).slice(0, 500))) : ok(d.result.result.value) }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })) })
}
const page = await connect(SITE)
const pub = () => page(`document.querySelector('#pub').textContent`)
// 谁都能发布，不用群链接：这个浏览器什么都没存过，钥匙现拿。没有钥匙、钥匙失效、钥匙权限不够都要说清楚，换好了再点一次就行
const retry = async k => { repo.key = k; await page(`document.querySelector('#pub button').click()`) }, dead = async why => { await wait(async () => /发布钥匙失效了/.test(await pub()), why); assert.equal(repo.puts.length, 0); assert.equal(await page(`localStorage.ghToken ?? ''`), '') }
await dead('没有钥匙'); assert.match(await page(`document.querySelector('#meta').textContent`), /还没有数据/)
await retry('github_pat_old'); await new Promise(r => setTimeout(r, 300)); await dead('钥匙失效'); await retry('github_pat_readonly'); await new Promise(r => setTimeout(r, 300)); await dead('权限不够')
await retry(KEY); await wait(async () => /已发布：新增 3 局/.test(await pub()), '发布成功')
// 结果要回报给 WeGame 页面；发布完才问名字，不选也算发布好了
const early = await connect('https://www.wegame.com.cn'); await wait(async () => /^已发布：新增 3 局/.test(await early(`document.getElementById('hex-board').shadowRoot.getElementById('say').textContent`)), 'WeGame 页面显示结果')
assert.match(await pub(), /你是谁/); assert.match(repo.log[0].commit.message, /^未署名：新增 3 局/); await page(`document.querySelector('#pub select').value = '甲'; document.querySelector('#pub form').requestSubmit()`); assert.equal(await page('localStorage.hexMe'), '甲')
// 刚发布完就刷新，线上还是旧数据：先看自己刚发的那份，不能退回旧榜；线上跟上了就扔掉那份
{ const meta = `document.querySelector('#meta').textContent`, kept = `localStorage.hexNew?.length > 0`; assert.match(await page(meta), /共 3 局/)
  repo.cdn = JSON.stringify({ ...JSON.parse(repo.text), rows: [], updated: 1 }); await page(`window.old = 1; location.reload()`); await wait(() => page(`!window.old && !!document.querySelector('#late')`), '刷新后仍是新榜')
  assert.match(await page(meta), /共 3 局/); assert.match(await pub(), /已经是新榜/); assert.equal(await page(kept), true)
  repo.cdn = null; await page(`refresh()`); assert.equal(await pub(), ''); assert.equal(await page(kept), false); assert.match(await page(meta), /共 3 局/)
  // 早就开着的标签页，切回来自己变新
  repo.cdn = JSON.stringify({ ...JSON.parse(repo.text), rows: JSON.parse(repo.text).rows.slice(1), updated: Date.now() }); await page(`Object.defineProperty(document, 'hidden', { value: false, configurable: true }); asked = 0; document.dispatchEvent(new Event('visibilitychange'))`)
  await wait(async () => /共 2 局/.test(await page(meta)), '切回来自己变新'); repo.cdn = null; await page(`refresh()`); assert.match(await page(meta), /共 3 局/) }
const saved = repo.text, j = JSON.parse(saved)
assert.deepEqual(j.rows.map(r => r.id), ['1', '6', '7'])
assert.ok(!/外|"o.|甲外|#9"|test-key/.test(saved), '名单外的人、openid、令牌都不能发出去')
assert.match(await page(`document.querySelector('#meta').textContent`), /日 18:00 起，共 3 局/)
assert.deepEqual(await page(`[...document.querySelectorAll('#rank .tier')].map(e => e.textContent)`), ['斗帝', '斗圣', '斗尊', '斗尊', '斗尊', '斗公'])
const webRank = () => page(`[...document.querySelectorAll('#rank li')].map(r => r.dataset.who + ',' + r.dataset.row)`)
const toolRank = b.rank.map(r => [r[1], +r[2], +r[3], +r[5], +r[6], +r[7]].join())
assert.deepEqual((await webRank()).sort(), toolRank.sort())        // 网页上的榜 = 书签里的榜
assert.deepEqual(await page(`[...document.querySelectorAll('#tops .card')].map(p => p.querySelector('b').textContent + p.querySelector('.num').textContent)`), ['小乙6', '甲11', '己2', 'べ戊2', '丙2'])   // 前三名，同分一起上，第一名在第二个位置
assert.ok(j.rows.every(r => r.sec === 1200 && r.five.every(p => p.length === 19)), '每局都要带趣味数据，1 号是补回来的')
// 趣味榜和排序。三局的伤害 [9,8,7,6,5] / [9,8,8,1,0] / [9,8,7,6,5]，手算
const panels = () => page(`Object.fromEntries([...document.querySelectorAll('.board')].map(b => [b.querySelector('h3').textContent, [...b.querySelectorAll('.line')].map(l => l.querySelector('.n').firstChild.data + l.querySelector('.num:last-child').textContent)]))`)
const P = await panels()
// 甲三局都有分（3 5 3）；丁三局都没分；赢的是全部三局里没人挂机的两局
assert.deepEqual(P.把把吃分, ['甲3 局', '小乙3 局']); assert.deepEqual(P.饿死了, ['丁3 局']); assert.deepEqual(P.连续当爹, ['甲3 局']); assert.ok(!P.焊死在马桶上?.includes('甲3 局')); assert.deepEqual(P.还在吃, ['甲3 局', '小乙3 局'])
assert.match(await page(`[...document.querySelectorAll('.board')].find(b => b.querySelector('h3').textContent === '把把吃分').querySelector('small').textContent`), /^\d+月\d+日 \d\d:\d\d 到 .*，共 11 分$/)
assert.equal(await page(`document.querySelector('#rank .last').textContent`), '353')
// 甲的 3、5、3 分拆成两段。再用五种得分和一局零分核对交集、顺序和宽度。
assert.deepEqual(await page(`[...document.querySelectorAll('#rank li:first-child .scores i')].map(i => [i.className, i.textContent, +i.style.flexGrow])`), [['D','2',6], ['DT','1',5]])
assert.deepEqual(await page(`(() => {
  const log = [['ST',4],['S',2],['D',3],['',0],['T',2],['DT',5]].map(([mark, pts]) => ({ mark, pts }))
  const bar = scoreBar({ log, pts: 16 }, 32)
  return [bar.firstChild.style.width, [...bar.querySelectorAll('i')].map(i => [i.className, +i.style.flexGrow])]
})()`), ['50%', [['D',3], ['DT',5], ['T',2], ['ST',4], ['S',2]]])
assert.deepEqual(P.万年老三, ['丙2 次']); assert.deepEqual(P.肝帝.slice(0, 1), ['甲3 局']); assert.deepEqual(P.五杀收藏家, ['甲3 次']); assert.deepEqual(P.炮台成精.slice(0, 2), ['甲9', '小乙8'])
assert.deepEqual(P.人头狗.slice(0, 2), ['己14.0', 'べ戊14.0']); assert.deepEqual(P.瘟神.slice(0, 1), ['己0%']); assert.deepEqual(P.气得睡不着, ['丙差 1', '丙差 1'])
// 每人三局都用同一个英雄。场均 1.4 分以上才算绝活，不到 1 分算绝症，中间的两边都不上
assert.deepEqual(P.绝活哥, ['甲的3.67 分', '小乙的泽拉斯2.00 分']); assert.deepEqual(P.绝症哥, ['丁的阿狸0.00 分', '丙的希瓦娜0.67 分'])
// 影焰只有伤害第一的人（甲）出；法师之靴不是成装，不能上榜；1310 人人都有
assert.deepEqual(P.最抢手装备, ['影焰3 次']); assert.deepEqual(P.最抢手海克斯, ['小丑学院15 次', '溢流3 次']); assert.deepEqual(P.全村都在抢[0], '英雄 1003 次')
assert.ok(!P.高分装备 && !P.版本答案, '次数不够不上高分榜'); assert.deepEqual(P.高分海克斯, ['小丑学院1.53 分'])
// 名单在固定高度里滚，没有展开按钮。没滚过的人碰到会提示，滚过一次就再也不提示
const roll = await page(`(async () => { const b = [...document.querySelectorAll('.board')].find(b => b.querySelector('.rows').scrollHeight > b.querySelector('.rows').clientHeight + 4), r = b.querySelector('.rows'), touch = () => { r.onpointerenter(); return b.querySelector('.nudge')?.textContent }, o = [r.clientHeight, b.querySelectorAll('.more').length, touch()]; r.scrollTop = 50; await new Promise(f => setTimeout(f, 200)); o.push(r.scrollTop > 0, !!b.querySelector('.nudge'), touch() ?? null); delete localStorage.hexRolled; return o })()`)
assert.ok(roll[0] < 400, '高度封顶'); assert.match(roll[2], /^往下滑，看全部 \d+ 个$/); assert.deepEqual([roll[1], ...roll.slice(3)], [0, true, false, null])
assert.ok(await page(`!!document.querySelector('.hero #gids').onsubmit`), '主页最上面能贴对局 ID')
{ const was = repo.text, puts = repo.puts.length, log = [...repo.log], x = JSON.parse(was); repo.text = JSON.stringify({ ...x, todo: [{ id: '40000001', t: 1 }, { id: '40000002', t: 1 }] })
  await page(`publish({ rows: [], solved: [['40000001', '重开局，不算']] })`); const y = JSON.parse(repo.text); assert.deepEqual([y.todo.map(t => t.say), y.solved], [['重开局，不算', undefined], undefined]); assert.match(repo.log[0].commit.message, /查清 1 局待补的/)
  assert.equal(await page(`document.querySelector('.hero .todo').hidden`), true, '别人贴的不显示')
  await page(`localStorage.hexAsked = JSON.stringify([{ id: '40000001', t: Date.now() }, { id: '40000002', t: Date.now() }]); draw()`); assert.match(await page(`document.querySelector('.hero .todo').textContent`), /^你贴的：1 局等着查，1 局有结果/); await page(`delete localStorage.hexAsked`); repo.text = was; repo.puts.length = puts; repo.log.splice(0, repo.log.length, ...log); await page(`document.querySelector('#pub').replaceChildren(); delete localStorage.hexNew; refresh()`) }
// 写进去了但回复丢了：不能一直停在「正在发布」，要自己核对，也不能发两遍
{ const was = repo.text, puts = repo.puts.length, log = [...repo.log], x = JSON.parse(was).rows[0]; repo.mute = true
  await page(`(async () => { const real = AbortSignal.timeout; AbortSignal.timeout = ms => real.call(AbortSignal, ms / 100); await publish({ rows: [{ ...board.rows[0], id: '50000010', t: board.rows[0].t + 1, five: board.rows[0].five.map((p, i) => [p[0], 777 - i, ...p.slice(2)]) }] }); AbortSignal.timeout = real })()`)
  assert.match(await pub(), /^已发布。刚才 GitHub 没回话/); assert.equal(repo.puts.length, puts + 1); assert.equal(JSON.parse(repo.text).rows.length, JSON.parse(was).rows.length + 1)
  repo.text = was; repo.puts.length = puts; repo.log.splice(0, repo.log.length, ...log); await page(`document.querySelector('#pub').replaceChildren(); delete localStorage.hexNew; refresh()`) }
// 拖回放文件：文件末尾的 JSON 里读出十个人，算分的直接发布；不算的说原因，不联网
{ const was = repo.text, puts = repo.puts.length, log = [...repo.log], L = JSON.parse(was).list.map(p => p.id), R0 = JSON.parse(was).rows
  const man = (who, team, i, o) => ({ RIOT_ID_GAME_NAME: who.split('#')[0], RIOT_ID_TAG_LINE: who.split('#')[1], TEAM: String(team), WIN: team === 100 ? 'Win' : 'Fail', SKIN: 'MasterYi', TOTAL_DAMAGE_DEALT_TO_CHAMPIONS: String(50000 - i), TOTAL_DAMAGE_TAKEN: String(1000 + i), CHAMPIONS_KILLED: '7', ITEM0: '3508', PLAYER_AUGMENT_1: '2100', GAME_ENDED_IN_EARLY_SURRENDER: '0', ...o })
  const rofl = (five, o) => 'RIOT\u0002录像{"gameLength"乱码}'.repeat(50) + JSON.stringify({ gameLength: 900400, lastGameChunkId: 1, statsJson: JSON.stringify([...five.map((n, i) => man(n, 100, i, o)), ...[...'ABCDE'].map((n, i) => man(n + '#9', 200, i, o))]) }) + '\u0001\u0002\u0000\u0000'
  const five = L.slice(0, 5), files = [['HN1-50000001.rofl', rofl(five)], ['HN1-50000002.rofl', rofl([...five.slice(0, 4), '路人#1'])], ['HN1-50000003.rofl', rofl(five, { GAME_ENDED_IN_EARLY_SURRENDER: '1' })], ['HN1-50000004.rofl', rofl(five, { PLAYER_AUGMENT_1: '0' })], ['改过名.rofl', rofl(five)], ['HN1-50000005.rofl', '乱写的']]
  const put = fs => page(`(async () => { heroes.set(11, { heroId: 11, alias: 'MasterYi' }); const d = new DataTransfer(); for (const [n, t] of ${JSON.stringify(files)}.filter(f => ${JSON.stringify(fs)}.includes(f[0]))) d.items.add(new File([t], n, { lastModified: ${now - 36e5} })); await replays([...d.files]); return document.querySelector('#gidsay').textContent })()`)
  asked.length = 0; const no = await put(files.slice(1).map(f => f[0]))
  assert.match(no, /^50000002：不算分，队里这些人不在名单上：路人#1。\n50000003：重开局，不算。\n50000004：不是海克斯大乱斗，不算。\n改过名.rofl：文件名里没有对局 ID.*\n50000005.*|读不了/s); assert.match(no, /HN1-50000005.rofl：读不了/); assert.equal(asked.length, 0)
  assert.equal(await put(['HN1-50000001.rofl']), '50000001：算分。'); const y = JSON.parse(repo.text), r = y.rows.find(r => r.id === '50000001')
  assert.equal(y.rows.length, R0.length + 1); assert.deepEqual([r.sec, r.win, r.t, r.five[0].slice(0, 9), r.five[0][13], r.five[0].slice(-2)], [900, true, now - 36e5 - 9e5, [five[0], 50000, 1000, 3, 'D', 11, 7, 0, 0], null, [[3508], [2100]]]); assert.equal(r.five[4][4], 'T')
  assert.match(await put(['HN1-50000001.rofl']), /已经在榜上了/)
  assert.deepEqual(await page(`(async () => { let o; const real = window.showOpenFilePicker; window.showOpenFilePicker = async x => { o = x; return [{ getFile: async () => new File(['乱写的'], 'HN1-50000009.rofl') }] }; await document.querySelector('#drop button').onclick(); window.showOpenFilePicker = real; await new Promise(r => setTimeout(r, 100)); return [o.id, o.startIn, /50000009.*读不了/.test(document.querySelector('#gidsay').textContent)] })()`), ['rofl', 'documents', true], '从「文档」打开')
  repo.text = was; repo.puts.length = puts; repo.log.splice(0, repo.log.length, ...log); await page(`document.querySelector('#pub').replaceChildren(); document.querySelector('#gidsay').hidden = true; delete localStorage.hexNew; refresh()`) }
// 每日战报：早上六点换天；默认榜显示当天升降，前三只提醒上升或入榜；选了「我是谁」就标出自己，不在前几名也补一行
assert.deepEqual(await page(`[dayOf(Date.parse('2026-12-24T05:59+08:00')), dayOf(Date.parse('2026-12-24T06:00+08:00'))].map(dayName)`), ['12月23日', '12月24日'])
// 一天一页，挨个点开加起来等于全部。别写死都在同一天：三局跨六点就分两天，白天跑和半夜跑结果不同
assert.equal(await page(`{ let n = 0; for (let i = 0; i < document.querySelectorAll('#daily .tabs button').length; i++) { document.querySelectorAll('#daily .tabs button')[i].click(); n += document.querySelectorAll('#daily .game').length } document.querySelector('#daily .tabs button').click(); n }`), await page('state.rows.length'))
await page(`{ const keep = [board.rows, localStorage.hexMe]; const [a, b] = [board.rows[0], board.rows[1]]; const flip = (r, t, pts) => ({ ...r, id: 't' + t, t: board.from + t * 864e5, five: a.five.map((p, i) => p.with(3, pts[i])) }); board.rows = [flip(a, 1, [0, 0, 0, 0, 5]), flip(a, 0, [3, 2, 1, 0, 0])]; localStorage.hexMe = board.list.find(p => p.who === (crunch().all[4].w)).id.split('#')[0]; draw(); window.seen = { dailyMoves: [...document.querySelectorAll('#rank .no small')].map(x=>x.textContent), labels: document.querySelectorAll('.shift, .readRank').length, changes: [{a:1,b:3},{a:1,b:2},{b:1,a:2,c:3},{a:1,b:2,d:3}].map(now => advanced({a:1,b:2,c:3},now)), mine: document.querySelectorAll('#rank .mine').length, me: document.querySelector('#me').innerText, days: document.querySelectorAll('#daily .tabs button').length }; board.rows = keep[0]; keep[1] ? localStorage.hexMe = keep[1] : delete localStorage.hexMe; draw() }`)
const seen = await page('window.seen'); assert.deepEqual(seen.dailyMoves, ['▲3','▼1','▼1','▼1','▼1']); assert.equal(seen.labels, 0); assert.deepEqual(seen.changes, [false,false,true,true]); assert.equal(seen.mine, 1); assert.match(seen.me, /第 5 名/); assert.equal(seen.days, 2)
// 对照上次查看，甲从第二升到第一，小乙被挤到第二。第三名多人并列，仅新进者有标。
const moves = await page(`(() => {
  const key = rankKey(), stored = localStorage.getItem(key), old = loadRanks(key)
  const current = totals(state.all), [a,b,c] = current
  const ranks = podium(current)
  ranks[rankId(a)] = 2; ranks[rankId(b)] = 1; delete ranks[rankId(c)]
  old['总排名'] = { t: board.updated, ranks }
  localStorage.setItem(key, JSON.stringify(old)); draw()
  const read = selector => [...document.querySelectorAll(selector)].map(r=>r.querySelector('.podiumMove')?.textContent ?? '')
  const total = read('#rank li'), tops = read('#tops .card'), summary = $('changes').textContent
  const demo = [{no:1,key:12,label:'甲装'},{no:2,key:11,label:'乙装'},{no:3,key:14,label:'丙装'}]
    .map(x=>({...x,who:[a.key],text:'10',faces:()=>[]}))
  saved['测试榜'] = {t:board.updated,ranks:{'11':1,'12':2,'13':3}}
  const box = panel('测试榜','',demo)
  const gear = [...box.querySelectorAll('.line')].map(r=>r.querySelector('.podiumMove')?.textContent ?? '')
  const result = [total,tops,gear,summary.includes(short(c.key)+' 新进第3名'),box.promotions.map(x => x.name + ' ' + x.note)]
  localStorage.setItem(key, stored); draw()
  return result
})()`)
assert.deepEqual(moves, [['新','','新','','',''], ['','新','新','',''], ['新','','新'], true, ['甲装 2 → 1','丙装 新进第3名']])
// 得分为主、胜率为次：搭档按两人得分之和排（甲乙三局 5+7+5 分）；同分时胜率高的名次高
assert.deepEqual(P.天作之合.slice(0, 2), ['小乙 + 甲5.67 分', 'べ戊 + 甲5.00 分']); assert.deepEqual(P.卧龙凤雏.slice(0, 1), ['丁 + 丙0.67 分']); assert.deepEqual(P.斗公预备役.slice(0, 1), ['丁0.00'])
// 天降克星：造 20 局，甲平时 5 分，跟己一起只有 0 分；丁本来就没分，跟谁都不上榜
{ const jinx = await page(`(() => { const keep = board, ids = [...'ABCDEF'].map(n => ({ id: n + '#1', who: n + '#1' })), row = (i, pts) => ({ id: 'j' + i, team: 100, t: board.from + i * 6e4, sec: 900, win: true, five: Object.entries(pts).map(([n, p]) => [n + '#1', 100, 100, p, '', 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, [], []]) })
  board = { ...board, list: ids, rows: [...Array(20)].map((_, i) => i % 2 ? row(i, { A: 5, B: 2, C: 0, D: 0, E: 0 }) : row(i, { A: 0, B: 5, C: 2, D: 0, F: 0 })) }; draw()
  const b = [...document.querySelectorAll('#duo .board')].find(b => b.querySelector('h3').textContent === '天降克星'), out = [...b.querySelectorAll('.line')].map(l => l.querySelector('.n').textContent + '|' + l.lastChild.textContent); board = keep; draw(); return out })()`)
  assert.deepEqual(jinx, ['A 遇上 F平时 5.00 分，一起 0.00，10 局|-5.00', 'B 遇上 E平时 5.00 分，一起 2.00，10 局|-3.00', 'C 遇上 E平时 2.00 分，一起 0.00，10 局|-2.00']) }
assert.deepEqual(await page(`placed([{ v: 2, avg: 2, rate: .2, n: 9 }, { v: 2, avg: 2, rate: .5, n: 1 }, { v: 3, avg: 3, rate: 0, n: 1 }], false, true).map(x => [x.no, x.rate])`), [[1, 0], [2, .5], [3, .2]])
// 英雄定位：101 当射手（乙三局都是他，承伤 2 1 2，每局死 1 次），102 当坦克兼法师，不算脆皮
await page(`heroes.clear(); heroes.set(101, { title: '射手', alias: 'x', roles: ['marksman'] }); heroes.set(102, { title: '肉', alias: 'y', roles: ['mage', 'tank'] }); draw()`)
const R = await panels(); assert.deepEqual(R.花样马桶奖, ['小乙2']); assert.deepEqual(R['JackeyLove 奖'], ['小乙3 次']); assert.deepEqual(R.脆皮也有大容量, ['小乙2', '小乙2', '小乙1'])
// 每局隔 28e5 毫秒，30 局排不到未来去（踩过：原来隔一小时，晚上七点以后跑，最后几局在明天，每日场次对不上）
// 离谱对局：29 局都是 20 分钟、我方 100 比 100；一局 40 分钟、死了 400 个。只有三局时不鉴定
assert.ok(!P.鉴定为离谱 && !P.离谱体质); assert.equal(P.加班局.length, 3); const plainRows = await page(`JSON.stringify(board.rows)`)
await page(`{ const r = board.rows[0], mk = (i, sec, k, d) => ({ ...r, id: 'x' + i, t: r.t + i * 28e5, sec, five: r.five.map(p => p.with(6, k).with(7, d)) }); board.rows = [...Array.from({ length: 29 }, (_, i) => mk(i, 1200, 20, 20)), mk(29, 2400, 30, 50)]; draw() }`)
const O = await panels(); assert.equal(O.鉴定为离谱.length, 1); assert.match(O.鉴定为离谱[0], /5\.4$/); assert.match(O.加班局[0], /40 分 00 秒$/); assert.match(O.血流成河[0], /400 个头$/); assert.match(O.惨案现场[0], /-100$/); assert.ok(!O.单方面屠杀); assert.match(O.离谱体质[0], /3%$/)
await page(`[...document.querySelectorAll('#odd .board')][0].querySelector('.line').click()`); assert.match(await page(`document.querySelector('#card').innerText`), /失败|胜利/); assert.match(await page(`document.querySelector('#card').innerText`), /打了 40 分 00 秒，人头 我方 150 : 250 对面[\s\S]*离谱：双方人头 400 个（平均 207 个）[\s\S]*看点[\s\S]*\S+、\S+、\S+、\S+、\S+ 创下单局最多击杀纪录：30\n[\s\S]*最多死亡纪录：50[\s\S]*五个人[\s\S]*30 \/ 50 \/ \d+[\s\S]*占全队 \d+%[\s\S]*双方人头\s*400\s*平均 207，第 1 \/ 30/); assert.ok(!/NaN|undefined|null|Infinity/.test(await page(`document.querySelector('#card').innerText`)))
assert.equal(await page(`document.querySelectorAll('#card .row').length + '|' + document.querySelectorAll('#card .turn button').length`), '5|1', '最新一局没有下一局'); assert.ok(await page(`[...document.querySelectorAll('#card .row, #card .news')].every(x => x.offsetWidth > document.querySelector('#card').clientWidth * .8)`), '战报没有被别处的样式挤坏'); assert.match(await page('location.hash'), /^#g\/x29$/);  await page(`document.querySelector('#card .turn button').click()`); assert.match(await page(`document.querySelector('#card').innerText`), /打了 20 分 00 秒/); assert.equal(await page(`document.querySelectorAll('#card .turn button').length`), 2)
await page(`document.querySelector('#card .name').click()`); assert.equal(await page(`document.querySelector('#card').open && document.querySelectorAll('#card .stats').length`), 1, '从一局点到个人资料');
{ const d = await page(`(() => { const c = document.querySelector('#card'), w = c.querySelector('#title').textContent, b = [...c.querySelectorAll('.days button')], n = b.map(x => parseInt(x.querySelector('b').textContent)), s = [...state.of.values()].find(s => short(s.w) === w), day = b.find(x => !x.disabled); day.click(); const one = c.querySelectorAll('.body details').length, now = parseInt(c.querySelector('.days [aria-pressed=true] b').textContent); c.querySelector('.days [aria-pressed=true]').click(); return [n.reduce((a, b) => a + b), s.n, one, now, c.querySelectorAll('.days [aria-pressed=true]').length, new Set(b.map(x => x.textContent)).size === b.length] })()`); assert.equal(d[0], d[1], '每天加起来等于总数'); assert.equal(d[2], d[3], '点一天只看那天'); assert.deepEqual(d.slice(4), [0, true]) }
 await page(`history.back()`); await wait(() => page(`document.querySelectorAll('#card .row').length === 5`), '按返回键回到那一局'); await page(`history.forward()`); await wait(() => page(`!!document.querySelector('#card .champs')`), '再前进到资料'); await page(`document.querySelector('#card details .plain').click()`); assert.equal(await page(`document.querySelectorAll('#card .row').length`), 5, '从个人资料点回战报')
await page(`document.querySelector('#shut').click(); document.querySelector('#records .card').click()`); assert.equal(await page(`document.querySelectorAll('#card .row').length`), 5, '单局纪录打开的是那一局'); await page(`document.querySelector('#shut').click(); board.rows = JSON.parse(${JSON.stringify('X')}.replace('X', () => PLAIN)); draw()`.replace('PLAIN', () => JSON.stringify(plainRows)))
// 差 5% 以内：正好 95% 也算。小乙离甲 5%，丙离小乙 4.2%
await page(`board.rows[0].five.forEach((p, i) => { p[1] = [100, 95, 91, 50, 1][i] }); draw()`)
const Q = await panels(); assert.deepEqual(Q.千年老二, ['小乙1 次']); assert.deepEqual(Q.煮熟的鸭子飞了, ['丙1 次']); await page('refresh()')
assert.ok(!P.千年老二 && !P.煮熟的鸭子飞了); assert.deepEqual(P.今晚谁是爹, ['甲3 次']); assert.deepEqual(P.核电站.slice(0, 2), ['甲27', '小乙24'])
await page(`[...document.querySelectorAll('#sort button')].find(b => b.textContent === '场均分').click()`)
assert.deepEqual(await page(`[...document.querySelectorAll('#rank li')].map(r => r.querySelector('.no').textContent + r.dataset.who.split('#')[0] + r.querySelector('.val').textContent)`), ['1甲3.67', '2小乙2.00', '2己2.00', '4べ戊1.00', '5丙0.67', '6丁0.00'])
// 高手榜：只拿了承伤第一的局整局去掉。再点一下开关回到总分榜
const top6 = () => page(`[...document.querySelectorAll('#rank li')].map(r => r.dataset.who.split('#')[0] + r.querySelector('.val').textContent + r.querySelector('.side').textContent)`)
await page(`document.querySelector('#pro').click()`); assert.deepEqual(await top6(), ['甲3.673 局，去掉 0 局', '小乙2.003 局，去掉 0 局', '丙0.673 局，去掉 0 局', 'べ戊0.001 局，去掉 1 局', '丁0.003 局，去掉 0 局', '己局数不够0 局，去掉 1 局'])
assert.deepEqual(await page(`[...document.querySelectorAll('#rank li')].map(r => r.dataset.who.split('#')[0] + r.querySelector('.no').textContent)`), ['甲1', '小乙2', '丙3', 'べ戊4▼1', '丁4▲2', '己'], '高手榜箭头对比总分榜，平位和局数不足不显示')
await page(`document.querySelector('#pro').click()`); assert.equal(await page(`document.querySelector('#pro').getAttribute('aria-checked') + document.querySelector('#sort [aria-pressed=true]').textContent`), 'false总分')
await page(`[...document.querySelectorAll('.who')].find(b => b.textContent.startsWith('己')).click()`)
assert.equal(await page(`document.querySelector('#title').textContent + document.querySelectorAll('dialog details').length`), '己1'); await page(`document.querySelector('#shut').click()`)

// ---- 再次发布：旧局保留、名单以新的为准；和别人撞车时说清楚 ----
await page(`publish({ ...board, rows: [], list: board.list.filter(p => !p.id.startsWith('己')) })`)
assert.equal(JSON.parse(repo.text).rows.length, 3); assert.match(await page(`document.querySelector('#meta').textContent`), /共 2 局/)
await page(`publish({ ...board, rows: board.rows.map(r => ({ ...r, five: r.five.map(p => p.slice(0, 5)) })) })`)          // 旧版书签发来的，不能冲掉趣味数据
assert.ok(JSON.parse(repo.text).rows.every(r => r.five[0].length === 19)); assert.match(await pub(), /已经是最新的/); assert.equal(repo.puts.length, 2, '没有变化就不提交')
repo.conflict = true; await page(`publish({ rows: [], list: [...board.list, { id: '新人#1', who: '新人#1' }] })`); assert.match(await pub(), /别人也在发布/); assert.equal(repo.puts.length, 2)
await page('refresh()'); assert.match(await page(`document.querySelector('#meta').textContent`), /共 2 局/)
assert.match(await pub(), /再发布一次/); repo.conflict = false; await page(`document.querySelector('#pub button').click()`); await wait(async () => /已发布/.test(await pub()), '重试发布'); repo.puts.length = 2

// ---- 新人第一次更新：只有书签，浏览器里什么都没有。名单和已有的局都从网页来，不重查详情 ----
const wg = early, newbie = async n => {
  run = n; await wg(`document.getElementById('hex-board')?.remove(); localStorage.clear(); document.querySelector('a').click()`); const at = x => `document.getElementById('hex-board').shadowRoot.getElementById('${x}')`
  await wait(() => wg(`!window.hexBusy && document.getElementById('hex-board')?.shadowRoot.getElementById('update').hidden === false`), '自动查完'); return wg(`${at('say')}.textContent + '|' + ${at('publish')}.hidden`)
}
hiccup = false; const keep = repo.text, seed = o => { repo.text = JSON.stringify({ ...JSON.parse(keep), updated: 0, read: undefined, list: [...'甲乙丙丁戊己'].map(n => ({ id: id(n), who: id(n) })), ...o }) }
seed({}); assert.match(await newbie(6), /^没有新的对局，网页已经是最新的。\|true$/); assert.deepEqual([n(6, 'SearchPlayer'), n(6, 'GetBattleDetail')], [1, 2], '只搜一个人，其余从两局旧对局里认出来'); assert.ok(n(6, 'GetBattleList', 'o甲') > 1)
seed({ read: now }); await newbie(7); assert.equal(n(7, 'GetBattleList', 'o甲'), 1, '别人刚查全过，只看第一页')
add('9', .01, [...'甲乙丙丁戊']); assert.match(await newbie(8), /^有 1 局新的。点「发布到网页」/); assert.equal(n(8, 'GetBattleDetail'), 3, '认人两局 + 新的一局')
await wg(`localStorage['hex.ran'] = Date.now(); document.querySelector('a').click()`); await new Promise(r => setTimeout(r, 600)); assert.equal(n(8, 'GetBattleDetail'), 3, '刚查过，不自动再查')
seed({ updated: now - 5 * 6e4 }); assert.match(await newbie(9), /^\d 分钟前才更新过，不用再查。/); assert.equal(log.filter(l => l[0] === 9).length, 0, '别人半小时内更新过，一次都不查')
// 平时只看上次更新前 1 小时之后的局；五分之一的机会悄悄多看一天，补上更早漏掉的。第一次用的人不抽
delete G[9]; const ago = m => m / 1440, S = x => `document.getElementById('hex-board').shadowRoot.getElementById('${x}')`
add('10', ago(150), [...'甲乙丙丁戊']); add('11', ago(200), [...'甲乙丙丁戊']); add('12', ago(2000), [...'甲乙丙丁戊']); seed({ read: now - 2 * 36e5 }); await wg('Math.random = () => .1')
assert.match(await newbie(10), /^有 1 局新的/, '上次更新是 2 小时前：150 分钟前的算，200 分钟前的不看；第一次用不多看')
const again = async r => { run = r; await wg(`${S('update')}.onclick()`); return wg(`${S('say')}.textContent`) }
await wg('Math.random = () => .2'); assert.match(await again(11), /^有 1 局新的/, '没抽中'); assert.equal(n(11, 'GetBattleList', 'o甲'), 1)
await wg('Math.random = () => .19'); assert.match(await again(12), /^有 2 局新的/, '抽中了，多看一天：200 分钟前的补上，33 小时前的不看'); assert.equal(n(12, 'GetBattleDetail'), 1, '已有的局不重读')
assert.deepEqual([10, 11, 12].map(r => n(r, 'GetBattleList', 'o丙')), [1, 0, 1], '隐藏了战绩的一天只问一次，抽中了才再问')
// 从头普查（网址带 ?hex=all）：刚更新过也从开赛日翻起，更早漏掉的都补上；中途要验证，过了接着查，翻过的列表不再翻；说出谁和名单里的人同队却没报名
seed({ updated: now, read: now }); await wg(`history.replaceState(0, '', '?hex=all')`); assert.match(await newbie(60), /人机验证/); assert.ok(n(60, 'GetBattleList', 'o甲') > 1, '翻到开赛日（平时只看一页；凌晨跑的话开赛日离得近，只有两页）')
{ const all = await again(61); assert.match(all, /普查完了.*和三四个名单里的人同队、自己不在名单上的：外#9（1 局）\n有 3 局还没发布/s) }
assert.deepEqual([n(61, 'GetBattleList', 'o甲'), n(61, 'GetBattleList', 'o戊')], [0, 1], '接着查，不从头来'); await again(62); assert.ok(n(62, 'GetBattleList', 'o甲') > 1, '查全之后再查，要看得到新局')
await wg(`history.replaceState(0, '', location.pathname)`); delete G[10]; delete G[11]; delete G[12]; repo.text = keep
// 贴对局 ID：一局一次请求；不算分的说清楚原因；正在从头查的时候贴，先停下查这几局
add('20000001', ago(300), [...'甲乙丙丁戊']); add('20000002', ago(310), [...'甲乙丙丁外']); add('20000003', ago(320), [...'甲乙丙丁戊'], { early: 1 }); add('20000004', ago(330), [...'甲乙丙丁戊'], { queue: 450 }); seed({ updated: now })
const paste = async (r, text) => { run = r; await wg(`${S('gid')}.value = ${JSON.stringify(text)}; ${S('one')}.onsubmit({ preventDefault() {} })`); return wg(`${S('say')}.textContent + '|' + ${S('publish')}.hidden`) }
await newbie(13); const got = await paste(14, 'HN1_20000001，20000002 20000003\n20000004 20000005')
assert.match(got, /20000001：.*算分。\n20000002：.*不算分，队里这些人不在名单上：外#9。\n20000003：重开局.*\n20000004：不是海克斯大乱斗.*\n20000005：查不到.*\n有 1 局还没发布.*\|false$/s)
assert.deepEqual([n(14, 'SearchPlayer'), n(14, 'GetBattleDetail'), n(14, 'GetBattleList')], [1, 5, 0]); assert.match(await paste(15, '随便写的'), /没看到对局 ID/)
seed({ read: now }); run = 16; await wg(`window.setTimeout = st; document.getElementById('hex-board').remove(); localStorage.clear(); document.querySelector('a').click()`); await wait(() => wg(`!!window.hexBusy`), '自动开始查')
assert.match(await paste(17, '20000001'), /^20000001：.*算分。\n有 1 局/); assert.equal(n(17, 'GetBattleList'), 0, '贴了 ID 就不再接着查')
await wg('window.setTimeout = (f, ms) => st(f, ms / 100)')          // 上面这条要按真实速度跑，快进一百倍的话还没贴就查完了
// 别人在网页上贴的（data.json 的 todo）：刚更新过也只查这几局；正常更新时顺手查掉。已有结论的、已经在榜上的不查
const day2 = now - 2 * DAY, owe = [{ id: '20000001', t: now }, { id: '20000002', t: now }, { id: '20000005', t: now }, { id: '20000006', t: day2 }, { id: '../x', t: now }, { id: '20000004', t: now, say: '不是海克斯大乱斗，不算' }]
seed({ updated: now, todo: owe }); const quick = await newbie(19); assert.match(quick, /20000001：.*算分。\n20000002：.*外#9。\n20000005：查不到.*有 1 局还没发布/s); assert.deepEqual([n(19, 'GetBattleList'), n(19, 'GetBattleDetail')], [0, 4])
seed({ updated: now, todo: owe.slice(1, 2) }); assert.match(await newbie(20), /有 1 局别人贴的查清了，不算分。.*\|false$/s, '只有不算分的也能发布结论')
seed({ read: now, todo: owe }); assert.match(await newbie(21), /20000001：.*算分。\n20000002/s); assert.ok(n(21, 'GetBattleList') > 1); assert.equal(n(21, 'GetBattleDetail', '20000004'), 0)
{ const half = JSON.parse(keep).rows[0]; assert.match(half.id, /^\d+$/) }
add('20000007', ago(100), [...'甲乙丙丁戊']); { const row = structuredClone(JSON.parse(keep).rows[0]); Object.assign(row, { id: '20000007', t: now - 90 * 6e4 }); row.five = row.five.map((p, i) => [id('甲乙丙丁戊'[i]), 9 - i, i + 1, 0, '', ...p.slice(5, 13), null, ...p.slice(14)]); seed({ updated: now, read: now, rows: [...JSON.parse(keep).rows, row] }) }
assert.match(await newbie(22), /20000007：.*算分/, '回放来的局，刚更新过也顺手补全'); assert.equal(n(22, 'GetBattleList'), 0); delete G['20000007']
seed({ updated: now, read: now - 2 * 36e5 }); await newbie(23); assert.ok(n(23, 'GetBattleList') > 1, '有人刚发布过一局，但很久没查全了：照样自动查')
// 直接改 data.json 加的新人（带 t）：他从头查，别人照旧只看最近的；查全过一次以后就和别人一样
{ const L = t => [...'甲乙丙丁戊己'].map(n => ({ id: id(n), who: id(n), ...(n === '甲' && { t }) })); seed({ read: now - 60e3, list: L(now) }); await newbie(25); assert.ok(n(25, 'GetBattleList', 'o甲') > 1); assert.equal(n(25, 'GetBattleList', 'o丁'), 1)
  seed({ read: now, list: L(now - 60e3) }); await newbie(26); assert.equal(n(26, 'GetBattleList', 'o甲'), 1) }
seed({ read: now, todo: owe }); await newbie(24)
// 发布时递过去的东西：结论里不能有名单外的人的名字；才贴的「查不到」不下结论，贴了一天以上的才下
const handed = await wg(`(async () => { const real = window.open; let got; const w = { postMessage: d => { got = d } }; window.open = () => w; ${S('publish')}.onclick(); window.open = real; const e = new Event('message'); Object.defineProperties(e, { origin: { value: 'https://someone.github.io' }, source: { value: w }, data: { value: 'hex-ready' } }); dispatchEvent(e); return JSON.stringify(got) })()`)
const gave = JSON.parse(handed); assert.deepEqual(gave.solved, [['20000002', '不算分，队里有 1 个人不在名单上'], ['20000006', '查不到，可能抄漏了数字，或者不是艾欧尼亚的']]); assert.ok(!handed.includes('外#9'))
for (const k in G) if (k.length === 8) delete G[k]; repo.text = keep

// ---- 备用方案：在更新页选游戏客户端取来的文件 → 发布。和 WeGame 的数据混着用 ----
const now2 = JSON.parse(repo.text); now2.list.push({ id: '己#1006', who: '己#1006' }); repo.text = JSON.stringify(now2)
const base = JSON.parse(readFileSync(new URL('client-game.json', import.meta.url), 'utf8')), who = [...'甲乙丙丁戊'], puuid = Object.fromEntries(who.map(n => ['p' + (who.indexOf(n) + 1), id(n)]))
const lcu = (gid, t, vals) => { const g = structuredClone(base); Object.assign(g, { gameId: gid, gameCreation: t }); vals?.forEach(([d, k], i) => Object.assign(g.participants[i].stats, { totalDamageDealtToChampions: d, totalDamageTaken: k })); return g }
const same = now2.rows.find(r => r.id === '1'), vals = who.map(n => same.five.find(p => p[0] === (n === '乙' ? id('乙') : id(n)))).map(p => [p[1], p[2]])
const pick = async text => { await page(`{ const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(text)}], 'x.json')); document.querySelector('#raw').files = d.files; document.querySelector('#raw').onchange() }`); return page(`document.querySelector('#got').textContent + '|' + (getComputedStyle(document.querySelector('#send')).display === 'none')`) }
await page(`location.href = 'install.html'`); await wait(() => page(`!!document.querySelector('#raw')?.onchange`), '更新页')
await wait(() => page(`!!document.querySelector('#gids').onsubmit`), '贴 ID 的框')
// 贴对局 ID：不用登录，记进 data.json 的 todo。贴过的、有结论的、已经在榜上的直接告诉他
const ask = async text => { await page(`document.querySelector('#gid').value = ${JSON.stringify(text)}; document.querySelector('#gids').onsubmit({ preventDefault() {} })`); return page(`document.querySelector('#gidsay').textContent`) }
const before3 = repo.text, puts3 = repo.puts.length, log3 = [...repo.log], todo = () => JSON.parse(repo.text).todo?.map(x => x.id + (x.say ?? '')), list = () => page(`document.querySelector('.todo').textContent`)
{ const x = JSON.parse(repo.text); x.rows[0].id = '30000009'; repo.text = JSON.stringify(x) }
assert.match(await ask('没有数字'), /没看到对局 ID/)
const type = text => page(`(() => { const i = document.querySelector('#gid'); i.value = ${JSON.stringify(text)}; i.oninput(); return i.value + '|' + i.maxLength })()`)
assert.equal(await type('<img src=x onerror=alert(1)> HN1_11601917114\n１１ 11601917115;DROP'), '1 1 11601917114 11601917115 |100'); assert.equal(await type('9'.repeat(300)), '9'.repeat(100) + '|100')
assert.match(await ask('1160191711411601917115'), /没看到对局 ID/, '两个粘在一起的不认'); assert.equal(repo.puts.length, puts3)
{ const evil = '<img src=x onerror="window.hacked=1">'; const shown = await page(`import('./store.js').then(m => { const f = document.createElement('form'), i = document.createElement('textarea'), o = document.createElement('p'), d = document.createElement('div'); d.append(f, o); document.body.append(d); localStorage.hexAsked = JSON.stringify([{ id: '11601917114', t: Date.now() }, { id: ${JSON.stringify(evil)}, t: Date.now() }]); m.byId(f, i, o)({ rows: [], todo: [{ id: ${JSON.stringify(evil)}, t: 1 }, { id: '11601917114', t: 1, say: ${JSON.stringify(evil)} }] }); const r = [d.querySelectorAll('li').length, d.querySelectorAll('img').length]; d.remove(); return r })`); assert.deepEqual(shown, [1, 0], '有人直接改 data.json 塞网页代码，也只当文字') }
assert.match(await ask('HN1_11601917114\n11601917115 11601917114 30000009'), /^这 2 局已被记录，下一次任意人使用 WeGame 更新数据时同步更新至网页。\n30000009：已经在榜上了。$/); assert.deepEqual(todo(), ['11601917114', '11601917115']); assert.match(repo.log[0].commit.message, /记下 2 局待补/)
assert.match(await page(`document.querySelector('#gidsay a').href`), /\/board\/install\.html$/); assert.match(await list(), /^你贴的：2 局等着查/)
assert.match(await ask('11601917114'), /已经记下了，等下次有人更新/); assert.equal(repo.puts.length, puts3 + 1, '贴过的不再写')
asked.length = 0; assert.match(await ask('11601917114 30000009'), /已经记下了.*\n30000009：已经在榜上了/s); assert.equal(asked.length, 0, '网页上已经读到的，一个请求都不发')
await page(`{ const f = document.querySelector('#gids'), i = document.querySelector('#gid'); i.value = '11601917120'; const e = { preventDefault() {} }; window.twice = Promise.all([f.onsubmit(e), f.onsubmit(e)]) } 0`); await page('twice'); assert.equal(asked.filter(m => m === 'PUT').length, 1, '连点两下只记一次')
repo.conflict = 2; assert.match(await ask('11601917116'), /^本次对局已被记录/, '撞车会自己重试'); repo.conflict = true; assert.match(await ask('11601917118'), /别人也在更新/); repo.conflict = false
{ const x = JSON.parse(repo.text); x.todo = [{ id: '11601917114', t: 1, say: '重开局，不算' }, { id: '11601917115', t: 1, say: '查不到，可能抄漏了数字' }]; repo.text = JSON.stringify(x) }
assert.match(await ask('11601917114 11601917115'), /^本次对局已被记录.*\n11601917114：重开局，不算。/s); assert.deepEqual(todo(), ['11601917114重开局，不算', '11601917115'], '查不到的可以再贴一次')
repo.key = ''; await page(`delete localStorage.ghToken`); assert.match(await ask('11601917119'), /发布钥匙失效了/); repo.key = KEY; assert.match(await ask('11601917119'), /^本次对局已被记录/, '没点过群链接也能贴'); await page(`delete localStorage.hexAsked`)
// 合并结论：改了名单，以前不算的要重查；上了榜的留着给贴的人看；有结果的只留 30 局，等着的一局不丢
const merged = await page(`import('./store.js').then(m => { const q = [{ id: 'a', t: 1 }, { id: 'b', t: 1, say: '不算' }, { id: 'c', t: 1 }], say = x => x.map(y => y.id + (y.say ?? '')).join(), many = [...Array(50)].map((_, i) => ({ id: 'x' + i, t: 1, say: i % 2 ? '' : 'y' })).concat([...Array(40)].map((_, i) => ({ id: 'z' + i, t: 1, say: 'y' }))); return [say(m.settle(q, [['a', '重开']], new Set(['c']))), say(m.settle(q, [], new Set(), true)), m.settle(many, [], new Set()).length] })`)
assert.deepEqual(merged, ['a重开,b不算', 'a,b,c', 55]); repo.text = before3; repo.puts.length = puts3; repo.log.splice(0, repo.log.length, ...log3)
assert.match(await page(`document.querySelector('#go').href + document.querySelector('#go').target`), /wegame\.com\.cn\/helper\/lol\/v2\/index\.html_blank$/)
assert.equal(await page(`document.querySelector('#mark').getAttribute('href')`), mark); assert.match(await page(`document.querySelector('#when').textContent`), /1 分钟前/)
assert.match(await pick('乱写的'), /读不了这个文件.*\|true$/)
assert.match(await pick(JSON.stringify({ names: puuid, games: [lcu(1, same.t, vals)] })), /有 1 局，五个人都在名单里的 1 局，其中网页上还没有的 0 局。\|true$/)
// 500 是新局；777 是 1 号局换了个编号，伤害承伤都一样，不能算两遍，也不能把更全的 WeGame 数据冲掉
assert.match(await pick(JSON.stringify({ names: puuid, games: [lcu(500, now - 36e5), lcu(777, same.t, vals)] })), /五个人都在名单里的 2 局，其中网页上还没有的 2 局。\|false$/)
await page(`document.querySelector('#send').click()`); await wait(async () => /已发布/.test(await page(`document.querySelector('#pub')?.textContent ?? ''`)), '备用方案发布成功')
const mix = JSON.parse(repo.text); assert.deepEqual(mix.rows.map(r => r.id), ['500', '1', '6', '7']); assert.equal(mix.rows[1].five[0][13], 1, 'MVP 还在'); assert.equal(mix.rows[0].five[0][13], null)
assert.match(await page(`document.querySelector('#meta').textContent`), /共 4 局/); assert.equal(await page('sessionStorage.hexPublish ?? null'), null)
assert.ok(!/NaN|undefined|null/.test(await page('document.body.innerText'))); await page(`profile(state.all[0].w); document.querySelectorAll('dialog details').forEach(d => { d.open = true })`); assert.ok(!/NaN|undefined|null/.test(await page(`document.querySelector('dialog').innerText`)))
// 之后 WeGame 查到了同一局：更全的数据补进去
await page(`publish({ ...board, rows: [{ ...board.rows[0], five: board.rows[0].five.map(p => p.map(v => v ?? 1)) }] })`); assert.equal(JSON.parse(repo.text).rows[0].five[0][13], 1); assert.equal(JSON.parse(repo.text).rows.length, 4)
// ---- 数据递过来时榜单还没读完、也没选过名字：照样要直接发布，不能一片空白 ----
slow = 1500; await page(`delete localStorage.hexMe; const r = JSON.parse(${JSON.stringify('@')}.replace('@', () => ROWS)); sessionStorage.hexPublish = JSON.stringify({ rows: [r] }); location.href = '${SITE}?slow'`.replace('ROWS', () => JSON.stringify(JSON.stringify({ ...JSON.parse(repo.text).rows[0], id: '888', t: now - 5e6, five: JSON.parse(repo.text).rows[0].five.map(p => p.with(1, p[1] + 7)) }))))
await wait(async () => /已发布：新增 1 局.*你是谁/s.test(await page(`document.querySelector('#pub')?.textContent ?? ''`)), '榜单没读完时直接发布')
slow = 0; await page(`localStorage.hexMe = '丙'`)
// ---- 引导页能看出书签装没装对 ----
const at = x => page(`document.querySelector('${x}')`+'.textContent')
await page(`delete localStorage.hexOk; location.href = 'install.html'`); await wait(() => page(`!!document.querySelector('#mark')?.onclick && document.querySelector('.n').textContent === '1'`), '引导页')
await page(`document.querySelector('#mark').click()`); assert.match(await at('#hint'), /不是点它/)
assert.equal(await page(`dispatchEvent(new KeyboardEvent('keydown', { key: 'd', metaKey: true, cancelable: true }))`), false, '拦住收藏'); assert.match(await at('#hint'), /不是收藏这个网页/)
await page(`{ const a = document.createElement('a'); a.href = document.querySelector('#mark').getAttribute('href'); document.body.append(a); a.click() }`); await wait(async () => /装好了/.test(await at('#hint')), '书签验证'); assert.equal(await at('.n'), '✓')
// ---- 以前的群链接照样能打开，从地址栏抹掉；公开的钥匙换过了就用新的 ----
await page(`delete localStorage.ghToken; location.href = '${SITE}?x#k=old'`); await wait(() => page(`localStorage.ghToken === 'github_pat_old' && !location.hash && !!document.querySelector('.update')`), '旧群链接')
assert.equal(await page(`import('./store.js').then(m => m.grant()).then(() => localStorage.ghToken)`), KEY); await page(`delete localStorage.ghToken`)
assert.equal(await page(`document.querySelector('.update').getAttribute('href') + document.querySelector('.update').target`), 'install.html_blank')
// ---- 修改记录：有人乱改分数，核对能看出来，点恢复能退回去 ----
assert.match(repo.log.at(-1).commit.message, /^未署名：新增 3 局，名单加了 .*，改了起止时间$/)
const good = repo.text, bad = JSON.parse(good); bad.rows[0].five[0][3] = 99; bad.rows.pop(); repo.text = JSON.stringify(bad); versions.set('commit0', '{}')
versions.set('evil', repo.text); repo.log.unshift({ sha: 'evil', parents: [{ sha: repo.log[0].sha }], commit: { message: '乙：新增 1 局', committer: { date: new Date().toISOString() } } }); versions.set(repo.log[1].sha, good)
await page(`localStorage.hexMe = '丙'; location.href = 'install.html#log'`); await wait(() => page(`document.querySelectorAll('#commits li').length > 3`), '修改记录')
const li = (n, k) => page(`document.querySelectorAll('#commits li')[${n}].querySelectorAll('button')[${k}].click()`), row = n => page(`document.querySelectorAll('#commits li')[${n}].innerText`)
await li(0, 0); await wait(async () => /实际改动：删掉 1 局，改了 1 局旧数据/.test(await row(0)), '核对结果'); assert.match(await row(0), /乙：新增 1 局/); assert.ok(!/恢复到这一版/.test(await row(0)), '最新一版不用恢复')
const puts = repo.puts.length; await li(1, 1); assert.match(await row(1), /再点一次/); assert.equal(repo.puts.length, puts, '第一下只是确认')
await li(1, 1); await wait(async () => /已恢复到/.test(await page(`document.querySelector('#logged').textContent`)), '恢复')
assert.deepEqual(JSON.parse(repo.text).rows, JSON.parse(good).rows); assert.match(repo.log[0].commit.message, /^丙：恢复到 .* 的版本（新增 1 局，改了 1 局旧数据）$/); assert.equal(repo.log.filter(c => c.sha === 'evil').length, 1, '乱改的那条也留着')
// ---- 元旦结算：只用模拟数据。页面先在别的赛期打开，切换到本届，模拟跨年定时器。----
repo.cdn = saved
await page(`location.href = '${SITE}?final'`)
await wait(() => page(`!!document.querySelector('#rank li') && document.readyState === 'complete'`), '普通榜单')
assert.deepEqual(await page(`[$('finalLink').hidden, $('finale').open]`), [true,false])
const end = Date.parse('2027-01-01T00:00:00+08:00'), start = Date.parse('2026-12-22T18:00:00+08:00')
const cup = { ...j, from:start, to:0, rows:[start-1,start,start+6*3600000,end-1,end,end+1].map((t,i) => ({ ...j.rows[1], id:String(i), t })) }
repo.cdn = JSON.stringify(cup)
await page(`window.clock = midnight - 60000; Date.now = () => clock; refresh()`)
assert.deepEqual(await page(`[$('finalLink').hidden, $('finale').open, state.rows.map(g=>g.id)]`), [true,false,['3','2','1']])
await page(`location.hash = '2027'`)
await wait(() => page(`$('finale').open`), '预览')
assert.match(await page(`$('champion').textContent`), /冠军甲15 积分/)
assert.equal(await page(`$('finalRows').children.length`), cup.list.length)
assert.match(await page(`$('honours').children[2].textContent`), /并列.*凌晨 1 场/)
// 认领使用已有身份，换人和取消都不写入比赛数据。名单里未出场的人只能看到提示。
const claimPlayer = id => page(`(() => {
  const pick = document.querySelector('#finale .claimPick select')
  pick.value = ${JSON.stringify(id)}
  pick.dispatchEvent(new Event('change'))
  return [localStorage.hexMe ?? '', $('personal').hidden, document.querySelectorAll('#finalRows .claimed').length]
})()`)
const beforeClaim = repo.puts.length
assert.equal(await page(`$('personal').hidden`), false)
assert.deepEqual(await claimPlayer(''), ['',true,0])
assert.deepEqual(await claimPlayer('甲'), ['甲',false,1])
assert.match(await page(`$('mySeason').textContent`), /甲.*总榜第 1 名.*15 分/)
assert.match(await page(`$('mySeason').textContent`), /赛季纪录/)
assert.match(await page(`$('mySeason').textContent`), /并列第 1 名/)
// 甲的 3 局各 10 杀，日期按 6 点换日。超过半数未达职业总量的一半时用场均比，仍能切回累计。
const reportRows = mode => page(`(() => {
  document.querySelector('.proTabs [value="${mode}"]').click()
  return [...document.querySelectorAll('.mainStat'), ...document.querySelectorAll('.extraStat')].map(x=>x.textContent)
})()`)
assert.match(await page(`document.querySelector('.standout').textContent`), /最特别的一局.*12月.*双第一/)
assert.match(await page(`document.querySelector('.myPeaks').textContent`), /单日最高分.*10 分.*拿分最多的英雄.*15 分/)
assert.deepEqual(await page(`[...$('chapters').children].map(x=>x.textContent)`),['序章','疯狂','高光','最胡','队友','够蹲','成就','BLG'])
assert.match(await page(`document.querySelector('.partners').textContent`), /同队最多.*各 3 局.*拿分也最多.*各 15 分/)
// 够蹲按开局归属。早八点比凌晨晚，11:59 开到下午仍算前一晚，12:00 另起一天。
assert.deepEqual(await page(`(() => {
  const keep=board
  try {
    return [712,840,1079,1080].map(minutes => {
      const rows=keep.rows.map(g=>g.id==='2'?{...g,t:cupStart+minutes*60000,sec:1752}:{...g,sec:960})
      board={...keep,rows};draw()
      return document.querySelector('.lateTime').textContent
    })
  } finally { board=keep;draw() }
})()`), ['06:21:12','08:29:12','12:28:12','00:15:59'])
assert.equal(await page(`document.querySelector('.myName').textContent`),'甲在 2026 的最后')
assert.equal(await page(`document.querySelectorAll('.proScene').length`),3)
assert.deepEqual(await page(`[...document.querySelectorAll('.trio img')].map(x=>x.alt)`),['Xun','Bin','ON'])
assert.match(await page(`document.querySelector('.busiest').textContent`),/12月22日.*2 局.*10 分/)
assert.match(await page(`document.querySelector('.binPool').textContent`), /世界冠军上单 Bin.*8 个不同的英雄.*1 个英雄.*0.13 倍/)
assert.deepEqual(await page(`[...document.querySelectorAll('.lineup img')].map(x=>x.alt)`),['Bin','Xun','Knight','Viper','ON'])
assert.equal(await page(`document.querySelector('.newWish').textContent`),'希望新的一年，你也能和 S16 的 BLG 一样圆满。')
const autoReport = await reportRows('auto')
assert.equal(autoReport.length,8)
assert.match(autoReport[1], /Knight 在世界赛场均拿下 4.58 次击杀.*场均拿下 10.00 次击杀.*2.18 倍/)
assert.match(autoReport[3], /ON 在世界赛场均送出 11.00 次助攻/)
assert.match(autoReport[4], /BLG 在世界赛平均每局打了 35 分 56 秒/)
const seasonReport = await reportRows('sum')
assert.equal(await page(`document.querySelectorAll('.proTabs [value=sum][aria-pressed=true]').length`),3)
assert.match(seasonReport[0], /Viper 在世界赛累计打出 532,522 点伤害/)
assert.match(seasonReport[1], /Knight 在世界赛累计拿下 87 次击杀.*累计拿下 30 次击杀.*0.34 倍/)
assert.match(seasonReport[3], /ON 在世界赛累计送出 209 次助攻/)
assert.match(seasonReport[2], /Xun 在世界赛累计扛下 535,427 点伤害/)
assert.match(seasonReport[4], /BLG 在世界赛打了 19 局，共用 11时22分52秒/)
assert.match(seasonReport[5], /伤害转化率.*Viper 161.9%/)
assert.match(seasonReport[6], /KDA.*零阵亡，不计算倍数/)
assert.match(seasonReport[7], /参团率.*Knight 77.8%/)
assert.deepEqual(seasonReport.slice(5),autoReport.slice(5))
assert.deepEqual(await reportRows('avg'),autoReport)
assert.match(await page(`document.querySelector('.proTitle').textContent`), /S16 的 BLG/)
assert.doesNotMatch(await page(`document.querySelector('.proNotes').textContent`), /全年|Monki|联赛|Yike|Creme|Meiko/)
await reportRows('auto')
assert.equal(await page(`(() => {
  const grid=$('feats'), toggle=document.querySelector('.featToggle')
  const visible=()=>[...grid.children].filter(x=>x.offsetWidth).length
  const n=grid.children.length, first=visible()
  if (+$('featTitle').querySelector('strong').textContent!==n || n<=6 || ![4,6].includes(first)) return false
  toggle.click()
  const complete=visible()===n && [...grid.children].every(x=>x.classList.contains('feat') && x.querySelector('.featRank'))
  toggle.click()
  return complete && visible()===first && toggle.textContent==='成就多到要刷屏啦！要展开吗'
})()`), true)
const bench = await page(`short(board.list.find(p=>!state.of.has(p.who)).id)`)
assert.deepEqual(await claimPlayer('丙'), ['丙',false,1])
assert.match((await reportRows('auto'))[6], /KDA.*Knight 9.15/)
assert.deepEqual(await claimPlayer(bench), [bench,false,1])
assert.match(await page(`$('mySeason').textContent`), /还没有有效对局/)
assert.equal(await page(`document.querySelectorAll('.standout,.proRow').length`),0)
assert.deepEqual(await claimPlayer('甲'), ['甲',false,1])
assert.equal(repo.puts.length,beforeClaim)
await page(`$('leaveFinal').click()`)
await wait(() => page(`!location.hash`), '退出预览')
await page(`clock = midnight - 100; dispatchEvent(new Event('pageshow')); clock = midnight`)
await wait(() => page(`$('finale').open && !$('finalLink').hidden`), '跨年自动结算')
assert.match(await page(`$('champion').textContent`), /冠军甲15 积分/)
repo.cdn = JSON.stringify({ ...cup, to:end, rows:[...cup.rows, { ...j.rows[1], id:'late', t:end-2 }] })
await page(`refresh()`)
assert.match(await page(`$('champion').textContent`), /20 积分/)
assert.equal(await page(`state.rows.length`), 4)
assert.match(await page(`$('mySeason').textContent`), /甲.*总榜第 1 名.*20 分/)
console.log('请求数', [1, 2, 3, 4, 5, 6, 7, 8, 9].map(r => log.filter(l => l[0] === r).length), '全部通过'); process.exit()
