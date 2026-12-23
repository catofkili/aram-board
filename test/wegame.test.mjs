// 运行：node test/wegame.test.mjs。假的 WeGame、假的 GitHub（同域名、自签证书）+ 无头 Chrome：
// 点书签 → 更新三次 → 备份恢复 → 触发人机验证 → 发布到网页（先填错令牌）→ 核对网页
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, readFileSync } from 'node:fs'
import { createServer } from 'node:https'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const T = mkdtempSync(join(tmpdir(), 'hex-')), DAY = 864e5, now = Date.now()
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${T}/k`, '-out', `${T}/c`, '-days', '2', '-subj', '/CN=x'], { stdio: 'ignore' })
const PORT = 20000 + Math.floor(Math.random() * 9000), SITE = 'https://someone.github.io/board/', KEY = 'test-key-1'

// 假 GitHub：仓库里的 data.json 和它的 sha。Pages 直接读同一份
const repo = { text: '{}', sha: 'sha0', puts: [], conflict: false }
const github = (q, body, r) => {
  const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' }
  const send = (code, x) => r.writeHead(code, head).end(typeof x === 'string' ? x : JSON.stringify(x))
  if (q.method === 'OPTIONS') return send(204, '')
  assert.equal(q.url.split('?')[0], '/repos/someone/board/contents/data.json')
  if (q.headers.authorization !== 'Bearer ' + KEY) return send(q.headers.authorization === 'Bearer read-only' ? 403 : 401, {})
  if (q.method === 'GET') return send(200, /raw/.test(q.headers.accept) ? repo.text : { sha: repo.sha })
  const b = JSON.parse(body); if (repo.conflict || b.sha !== repo.sha) return send(409, {})
  repo.text = Buffer.from(b.content, 'base64').toString(); repo.sha = 'sha' + repo.puts.push(repo.text); send(200, {})
}
const html = readFileSync(new URL('../install.html', import.meta.url), 'utf8')

// 甲乙丙丁戊己 在白名单。乙：搜索永远报错；丙：隐藏战绩；丁：第 2 次起搜不到（改名）；庚：查无此人
const id = n => ({ 甲: '甲#1001', 乙: '乙 乙#1002', 丙: '丙#1003', 丁: '丁#1004', 戊: 'べ戊#1005', 己: '己#1006' }[n] ?? `${n}#9`)
let run = 0, hiccup = true; const log = []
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
    if (b.id === 'o甲' && b.offset === 10 && hiccup) { hiccup = false; return null }        // 网络抖一下，应自动重试
    const mine = Object.values(G).filter(g => g.five.some(n => 'o' + n === b.id)).sort((x, y) => y.t - x.t)
    return ok({ battles: mine.slice(b.offset, b.offset + 10).map(g => ({ game_id: g.gid, game_start_time: String(g.t), game_queue_id: g.queue, was_early_surrender: g.early, team_made_size: g.size })) })
  }
  const g = G[b.game_id]
  if (g.gid === '6' && run === 1) return err(8000002)
  const side = (names, team, v) => names.map((n, i) => ({ openid: 'o' + n, tagName: encodeURIComponent(id(n)), teamId: team, win: g.leaver ? 'LeaverFail' : 'Win', totalDamageToChampions: v[i][0], totalDamageTaken: v[i][1],
    championId: 100 + i, championsKilled: 10 + i, numDeaths: i, assists: 20 - i, goldEarned: 15000 + i, timeCcingOthers: 30 + i, quadraKills: 0, pentaKills: i === 0 ? 1 : 0, battleHonour: { isMvp: i === 0 ? 1 : 0, isSvp: 0 },
    totalHealthToMate: 0, totalTimeSpentDead: 60 + i, turretsKilled: 1, item0: i === 0 ? 4645 : 0, item1: 3020, item2: 0, item6: 220013, playerAugment1: 1310, playerAugment2: i === 1 ? 1311 : 0 }))
  return ok({ battle_detail: { game_time_played: 1200, player_details: [...side(g.five, 200, g.vals), ...side(g.foe, 100, g.vals)] } })
}
// 页面里的操作：点书签链接 → 填白名单 → 点更新，三次；把看到的东西送回来
const driver = `
const st = setTimeout; window.setTimeout = (f, ms) => st(f, ms / 100)
const send = (p, x) => fetch(p, { method: 'POST', body: JSON.stringify(x) })
onunhandledrejection = e => send('/error', String(e.reason?.stack ?? e.reason))
onerror = m => send('/error', String(m))
onload = async () => {
  const doc = new DOMParser().parseFromString(await (await fetch('/tool')).text(), 'text/html')
  const bookmark = new Function(doc.scripts[0].textContent.split("document.getElementById('mark').href")[0] + 'return bookmark')()
  const a = document.createElement('a'); a.href = bookmark('${SITE}'); document.body.append(a)
  const week = () => { localStorage['hex.from'] = JSON.stringify(new Date(Date.now() - 7 * 864e5).toLocaleDateString('sv') + 'T00:00') }; localStorage['hex.from'] = '"2020-01-01"'
  const out = []
  for (let i = 1; i <= 3; i++) {
    await send('/run', i); a.click(); await new Promise(r => st(r, 300))
    const $ = x => document.getElementById('hex-board').shadowRoot.getElementById(x)
    if (i === 1) { out.push({ n: $('count').textContent, from: $('from').value }); week(); $('from').value = JSON.parse(localStorage['hex.from']); $('list').value = '甲＃1001\\r\\n乙 乙#1002＝小乙\\n丙#1003\\n 丁#1004 \\n\\u2066べ戊#1005\\u2069\\n己#1006\\n庚#77\\n已#1006'; $('list').onchange() }
    if (i === 2) {   // 装作 1 号局是旧版书签存的：没有趣味数据，这次更新要补上
      const g = JSON.parse(localStorage['hex.games']); g[1].ps.forEach(p => delete p.x); delete g[1].sec; localStorage['hex.games'] = JSON.stringify(g)
      a.click(); await new Promise(r => st(r, 300))
    }
    await document.getElementById('hex-board').shadowRoot.getElementById('update').onclick()
    out.push({ login: $('login').hidden, say: $('say').textContent, note: $('note').textContent, rank: [...$('rank').rows].slice(1).map(r => [...r.cells].map(c => c.textContent)), games: $('games').rows.length - 1, boards: document.querySelectorAll('#hex-board').length })
  }
  // 备份 → 清空浏览器数据 → 重开 → 从文件恢复
  const $ = x => document.getElementById('hex-board').shadowRoot.getElementById(x)
  const rows = () => [...$('rank').rows].slice(1).map(r => r.textContent)
  const before = rows(); let blob; const make = URL.createObjectURL; URL.createObjectURL = b => make.call(URL, blob = b)
  $('backup').onclick(); localStorage.clear(); week(); a.click(); await new Promise(r => st(r, 300))
  const empty = rows().length, dt = new DataTransfer(); dt.items.add(new File([blob], 'b.json')); $('file').files = dt.files
  await $('file').onchange(); const after = rows(), said = $('say').textContent
  const dt2 = new DataTransfer(); dt2.items.add(new File(['乱写的'], 'x.json')); $('file').files = dt2.files; await $('file').onchange()
  out.push({ before, empty, after, said, junk: $('say').textContent, kept: rows() })
  // 人机验证：第一下说清楚，第二下根本不发请求
  await send('/run', 4); await $('update').onclick(); const v1 = $('say').textContent; await send('/run', 5); await $('update').onclick()
  out.push({ v1, v2: $('say').textContent, publish: !$('publish').hidden })
  $('from').value = new Date(Date.now() - 3 * 864e5).toLocaleDateString('sv') + 'T18:00'; $('publish').onclick()
  await send('/done', out)
}`
const out = await new Promise((resolve, reject) => {
  const s = createServer({ key: readFileSync(`${T}/k`), cert: readFileSync(`${T}/c`) }, async (q, r) => {
    let body = ''; for await (const c of q) body += c
    if (q.headers.host === 'api.github.com') return github(q, body, r)
    if (q.headers.host === 'someone.github.io' && q.url === '/board/install.html') return r.setHeader('Content-Type', 'text/html; charset=utf-8').end(html)
    if (q.headers.host === 'someone.github.io') return q.url === '/board/' ? r.setHeader('Content-Type', 'text/html; charset=utf-8').end(readFileSync(new URL('../index.html', import.meta.url))) : q.url === '/board/data.json' ? r.end(repo.text) : q.url === '/board/names.json' ? r.end(readFileSync(new URL('../names.json', import.meta.url))) : r.writeHead(404).end()
    if (q.url.startsWith('/helper/')) return r.setHeader('Content-Type', 'text/html; charset=utf-8').end(`<!doctype html><body><script>${driver}</script>`)
    if (q.url === '/tool') return r.end(html)
    if (q.url === '/error') { r.end('0'); return reject(Error(JSON.parse(body))) }
    if (q.url === '/run') { run = JSON.parse(body); return r.end('0') }
    if (q.url === '/done') { r.end('0'); return resolve(JSON.parse(body)) }
    if (!q.url.startsWith('/api/')) return r.writeHead(404).end()
    const fn = q.url.split('/').pop(), b = JSON.parse(body); log.push([run, fn, b.game_id ?? b.id ?? b.nickname])
    const x = reply(fn, b); x ? r.end(JSON.stringify(x)) : q.socket.destroy()
  }).listen(0, '127.0.0.1', () => {
    const c = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless', '--no-first-run', '--no-proxy-server', `--user-data-dir=${T}/p`, '--ignore-certificate-errors',
      `--host-resolver-rules=${['www.wegame.com.cn', 'someone.github.io', 'api.github.com', 'game.gtimg.cn'].map(h => `MAP ${h}:443 127.0.0.1:${s.address().port}`)}`, '--disable-popup-blocking', `--remote-debugging-port=${PORT + 1}`, 'https://www.wegame.com.cn/helper/lol/v2/index.html'], { stdio: 'ignore' })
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
assert.equal(first.n, '34'); assert.equal(first.from, '2026-12-22T18:00', '旧版存的日期要换成新的起始时间')
// 第 1 次：6 号详情失败；乙靠队友记录认出来；丙隐藏也照算
assert.deepEqual(pts(a), { '甲#1001': 6, 小乙: 4, 'べ戊#1005': 2, '己#1006': 2, '丙#1003': 0, '丁#1004': 0 })
assert.match(a.note, /有效 2 局。未计入：重开 1 局，队里有非白名单的人 1 局/)
assert.match(a.say, /丙#1003 隐藏了战绩/); assert.match(a.say, /查不到：庚#77（名字或编号不对/); assert.match(a.say, /查不到：已#1006（真名是不是 己#1006？/); assert.match(a.say, /有 1 局详情没读到/)
assert.equal(n(1, 'GetBattleDetail', '2') + n(1, 'GetBattleDetail', '4') + n(1, 'GetBattleDetail', '510'), 0)
// 第 2 次：补上 6 号，丁改名仍认得，已有的不重复查
assert.deepEqual(pts(b), { '甲#1001': 11, 小乙: 6, '丙#1003': 2, 'べ戊#1005': 2, '己#1006': 2, '丁#1004': 0 })
assert.equal(n(2, 'GetBattleDetail'), 2); assert.equal(n(2, 'GetBattleDetail', '1'), 1);   // 6 号重查，1 号补趣味数据
 assert.match(b.note, /有效 3 局/); assert.equal(b.boards, 1)
// 第 3 次：登录过期 → 说清楚，已有数据不丢
assert.match(c.say, /没登录或登录过期/); assert.deepEqual([a.login, c.login], [true, false], '登录过期时才露出「去首页登录」'); assert.deepEqual(c.rank, b.rank)
assert.equal(d.empty, 0); assert.deepEqual(d.after, d.before); assert.equal(d.before.length, 6); assert.equal(d.said, '已恢复。')
assert.match(d.junk, /不是记分备份/); assert.deepEqual(d.kept, d.before)
assert.match(e.v1, /要求人机验证/); assert.match(e.v2, /再等 30 分钟/); assert.equal(log.filter(l => l[0] === 5).length, 0); assert.ok(e.publish)

// ---- 发布到网页：用调试协议操作弹出来的排行榜页 ----
const wait = async (f, what) => { for (let i = 0; i < 50; i++) { const x = await f(); if (x) return x; await new Promise(r => setTimeout(r, 100)) } throw Error('等不到：' + what) }
const tab = await wait(async () => (await (await fetch(`http://127.0.0.1:${PORT + 1}/json`)).json()).find(t => t.url.startsWith(SITE)), '排行榜页')
const ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise(r => { ws.onopen = r }); let seq = 0
const page = expression => new Promise((ok, no) => { const id = ++seq; const h = m => { const d = JSON.parse(m.data); if (d.id !== id) return; ws.removeEventListener('message', h); d.result.exceptionDetails ? no(Error(JSON.stringify(d.result.exceptionDetails))) : ok(d.result.result.value) }; ws.addEventListener('message', h); ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, awaitPromise: true, returnByValue: true } })) })
const type = k => page(`document.querySelector('#pub input').value = '${k}'; document.querySelector('#pub form').requestSubmit()`)
const pub = () => page(`document.querySelector('#pub').textContent`)
await wait(async () => /第一次发布/.test(await pub()), '令牌框'); assert.match(await page(`document.querySelector('#meta').textContent`), /还没有数据/)
await type('wrong'); await wait(async () => /令牌不对/.test(await pub()), '令牌错误提示')
await type('read-only'); await wait(async () => /没有写这个仓库的权限/.test(await pub()), '权限不够提示'); assert.equal(repo.puts.length, 0)
await type(KEY); await wait(async () => /已发布/.test(await pub()), '发布成功')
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
assert.deepEqual(P.万年老三, ['丙2 次']); assert.deepEqual(P.肝帝.slice(0, 1), ['甲3 局']); assert.deepEqual(P.五杀收藏家, ['甲3 次']); assert.deepEqual(P.炮台成精.slice(0, 2), ['甲9', '小乙8'])
assert.deepEqual(P.人头狗.slice(0, 2), ['己14.0', 'べ戊14.0']); assert.deepEqual(P.瘟神.slice(0, 1), ['己0%']); assert.deepEqual(P.气得睡不着, ['丙差 1', '丙差 1'])
// 影焰只有伤害第一的人（甲）出；法师之靴不是成装，不能上榜；1310 人人都有
assert.deepEqual(P.最抢手装备, ['影焰3 次']); assert.deepEqual(P.最抢手海克斯, ['小丑学院15 次', '溢流3 次']); assert.deepEqual(P.全村都在抢[0], '英雄 1003 次')
assert.ok(!P.高分装备 && !P.版本答案, '次数不够不上高分榜'); assert.deepEqual(P.高分海克斯, ['小丑学院1.53 分'])
// 得分为主、胜率为次：搭档按两人得分之和排（甲乙三局 5+7+5 分）；同分时胜率高的名次高
assert.deepEqual(P.天作之合.slice(0, 2), ['小乙 + 甲5.67 分', 'べ戊 + 甲5.00 分']); assert.deepEqual(P.卧龙凤雏.slice(0, 1), ['丁 + 丙0.67 分']); assert.deepEqual(P.斗公预备役.slice(0, 1), ['丁0.00'])
assert.deepEqual(await page(`placed([{ v: 2, avg: 2, rate: .2, n: 9 }, { v: 2, avg: 2, rate: .5, n: 1 }, { v: 3, avg: 3, rate: 0, n: 1 }], false, true).map(x => [x.no, x.rate])`), [[1, 0], [2, .5], [3, .2]])
// 英雄定位：101 当射手（乙三局都是他，承伤 2 1 2，每局死 1 次），102 当坦克兼法师，不算脆皮
await page(`heroes.set(101, { title: '射手', alias: 'x', roles: ['marksman'] }); heroes.set(102, { title: '肉', alias: 'y', roles: ['mage', 'tank'] }); draw()`)
const R = await panels(); assert.deepEqual(R.花样马桶奖, ['小乙2']); assert.deepEqual(R['JackeyLove 奖'], ['小乙3 次']); assert.deepEqual(R.脆皮也有大容量, ['小乙2', '小乙2', '小乙1'])
// 差 5% 以内：正好 95% 也算。小乙离甲 5%，丙离小乙 4.2%
await page(`board.rows[0].five.forEach((p, i) => { p[1] = [100, 95, 91, 50, 1][i] }); draw()`)
const Q = await panels(); assert.deepEqual(Q.千年老二, ['小乙1 次']); assert.deepEqual(Q.煮熟的鸭子飞了, ['丙1 次']); await page('refresh()')
assert.ok(!P.千年老二 && !P.煮熟的鸭子飞了); assert.deepEqual(P.今晚谁是爹, ['甲3 次']); assert.deepEqual(P.核电站.slice(0, 2), ['甲27', '小乙24'])
await page(`[...document.querySelectorAll('#sort button')].find(b => b.textContent === '场均分').click()`)
assert.deepEqual(await page(`[...document.querySelectorAll('#rank li')].map(r => r.querySelector('.no').textContent + r.dataset.who.split('#')[0] + r.querySelector('.val').textContent)`), ['1甲3.67', '2小乙2.00', '2己2.00', '4べ戊1.00', '5丙0.67', '6丁0.00'])
await page(`[...document.querySelectorAll('.who')].find(b => b.textContent.startsWith('己')).click()`)
assert.equal(await page(`document.querySelector('#title').textContent + document.querySelectorAll('dialog details').length`), '己1'); await page(`document.querySelector('#shut').click()`)

// ---- 再次发布：旧局保留、名单以新的为准；和别人撞车时说清楚 ----
await page(`publish({ ...board, rows: [], list: board.list.filter(p => !p.id.startsWith('己')) })`)
assert.equal(JSON.parse(repo.text).rows.length, 3); assert.match(await page(`document.querySelector('#meta').textContent`), /共 2 局/)
await page(`publish({ ...board, rows: board.rows.map(r => ({ ...r, five: r.five.map(p => p.slice(0, 5)) })) })`)          // 旧版书签发来的，不能冲掉趣味数据
assert.ok(JSON.parse(repo.text).rows.every(r => r.five[0].length === 19)); repo.puts.pop()
repo.conflict = true; await page('publish(board)'); assert.match(await pub(), /别人也在发布/); assert.equal(repo.puts.length, 2)
await page('refresh()'); assert.match(await page(`document.querySelector('#meta').textContent`), /共 2 局/)
assert.match(await pub(), /再发布一次/); repo.conflict = false; await page(`document.querySelector('#pub button').click()`); await wait(async () => /已发布/.test(await pub()), '重试发布'); repo.puts.length = 2

// ---- 备用方案：在更新页选游戏客户端取来的文件 → 发布。和 WeGame 的数据混着用 ----
const now2 = JSON.parse(repo.text); now2.list.push({ id: '己#1006', who: '己#1006' }); repo.text = JSON.stringify(now2)
const base = JSON.parse(readFileSync(new URL('client-game.json', import.meta.url), 'utf8')), who = [...'甲乙丙丁戊'], puuid = Object.fromEntries(who.map(n => ['p' + (who.indexOf(n) + 1), id(n)]))
const lcu = (gid, t, vals) => { const g = structuredClone(base); Object.assign(g, { gameId: gid, gameCreation: t }); vals?.forEach(([d, k], i) => Object.assign(g.participants[i].stats, { totalDamageDealtToChampions: d, totalDamageTaken: k })); return g }
const same = now2.rows.find(r => r.id === '1'), vals = who.map(n => same.five.find(p => p[0] === (n === '乙' ? id('乙') : id(n)))).map(p => [p[1], p[2]])
const pick = async text => { await page(`{ const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(text)}], 'x.json')); document.querySelector('#raw').files = d.files; document.querySelector('#raw').onchange() }`); return page(`document.querySelector('#got').textContent + '|' + (getComputedStyle(document.querySelector('#send')).display === 'none')`) }
await page(`location.href = 'install.html'`); await wait(() => page(`!!document.querySelector('#raw')?.onchange`), '更新页')
assert.match(await page(`document.querySelector('#go').href + document.querySelector('#go').target`), /wegame\.com\.cn\/helper\/lol\/v2\/index\.html_blank$/)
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
console.log('请求数', [1, 2, 3, 4, 5].map(r => log.filter(l => l[0] === r).length), '全部通过'); process.exit()
