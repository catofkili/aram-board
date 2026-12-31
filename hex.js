// 计分规则，和 WeGame 书签要跑的代码。
// 书签本身只有一行：加载这个文件。所以改了这里，大家下次点书签就是新的，不用重新拖
export const SITE = new URL('.', import.meta.url).href                    // …/aram-board/
export const DATA = SITE.slice(0, -1) + '-data/data.json'                 // 数据单独一个仓库：…/aram-board-data/

// ---- 书签和备用方案共用：算分、整理成网页要的格式。计分规则只有这一处 ----
// 名次 = 比自己高的人数，所以并列的人拿同样的分
export function score(games, players, from = 0, to = Infinity) {
  const rank = new Map(), rows = [], skipped = { remake: 0, outsider: 0 }
  for (const g of games) {
    if (g.t < from || g.t >= to) continue
    if (g.bad) { skipped.remake++; continue }
    let counted = false
    for (const team of [100, 200]) {
      const five = g.ps.filter(p => p.team === team)
      if (five.length !== 5 || !five.every(p => players.has(p.u))) continue
      counted = true
      const above = (p, k) => five.filter(q => q[k] > p[k]).length
      const row = five.map(p => {
        const d = above(p, 'dmg'), tank = above(p, 'taken') === 0
        const pts = (d === 0 ? 3 : d === 1 ? 2 : 0) + (tank ? 2 : 0)
        const who = players.get(p.u)
        const r = rank.get(who) ?? { who, pts: 0, n: 0, first: 0, second: 0, tank: 0 }
        r.pts += pts; r.n++; r.first += d === 0; r.second += d === 1; r.tank += tank
        rank.set(who, r)
        return { who, u: p.u, dmg: p.dmg, taken: p.taken, pts, mark: (d === 0 ? 'D' : d === 1 ? 'S' : '') + (tank ? 'T' : ''), x: p.x }
      })
      const foes = g.ps.filter(p=>p.team!==team).map(p=>p.combo ?? (p.x && [p.x[0],p.x[13]]))
      const complete = foes.length===5 && foes.every(x=>x?.[0] && Array.isArray(x[1]) && x[1].some(Boolean))
      rows.push({ ...(complete ? {foes} : {}), id: g.id, team, t: g.t, sec: g.sec, win: five[0].win, row: row.sort((a, b) => b.dmg - a.dmg) })
    }
    if (!counted) skipped.outsider++
  }
  return {
    rank: [...rank.values()].sort((a, b) => b.pts - a.pts || a.n - b.n).map((r, _, all) => ({ ...r, no: all.findIndex(x => x.pts === r.pts) + 1 })),   // 同分同名次，和网页一致
    rows: rows.sort((a, b) => b.t - a.t), skipped,
  }
}
export const toSite = scored => scored.rows.map(g => ({ ...(g.foes ? {foes:g.foes} : {}), id: g.id, team: g.team, t: g.t, sec: g.sec, win: g.win, five: g.row.map(p => [p.who, p.dmg, p.taken, p.pts, p.mark, ...(p.x ?? [])]) }))
const slots = (p, name, n, from) => Array.from({ length: n }, (_, i) => +p[name + (i + from)] || 0).filter(Boolean)

// ---- 备用方案：client/pull.ps1 从游戏客户端取来的原始对局 → 网页要的格式 ----
// 客户端里没有 MVP、给队友的治疗、阵亡时间，存成 null，网页算平均时会跳过。顺序同 HEX 里的 extra()
export function fromClient(file, board) {
  const listed = new Set(board.list.map(p => p.id)), players = new Map(Object.entries(file.names).filter(([, id]) => listed.has(id)))
  const games = file.games.map(g => {
    const puuid = new Map(g.participantIdentities.map(x => [x.participantId, x.player.puuid]))
    return { id: String(g.gameId), t: g.gameCreation, sec: g.gameDuration, bad: g.participants[0].stats.gameEndedInEarlySurrender || String(g.endOfGameResult).startsWith('Abort'),
      ps: g.participants.map(({ participantId, teamId, championId, stats: s }) => ({ u: puuid.get(participantId), team: teamId, win: s.win, dmg: s.totalDamageDealtToChampions, taken: s.totalDamageTaken,
        x: [championId, s.kills, s.deaths, s.assists, s.goldEarned, s.timeCCingOthers, s.quadraKills, s.pentaKills, null, null, null, s.turretKills, slots(s, 'item', 6, 0), slots(s, 'playerAugment', 6, 1)] })) }
  })
  return toSite(score(games, players, board.from, board.to || Infinity))
}

// ---- 书签。在 WeGame 自己的页面里运行，用的是当前登录，只查战绩 ----
export async function HEX() {
  if (window.hexBusy) return document.documentElement.append(window.hexBusy)        // 正在查的时候又点了一次：不要开第二份，不然请求翻倍
  document.getElementById('hex-board')?.remove()

  const AREA = 1                                          // 艾欧尼亚
  const QUEUES = new Set([2400, 2401, 2403, 2405, 2410])  // 海克斯大乱斗，2410 是巅峰赛
  const DAY = 864e5

  // ponytail: 存在 localStorage，约 5 MB，够存三千局左右。满了先丢掉起始日期之前的局（网页上已发布的不受影响）；还不够再换 IndexedDB
  const load = (k, d) => JSON.parse(localStorage['hex.' + k] ?? 'null') ?? d
  const save = (k, v) => {
    try { localStorage['hex.' + k] = JSON.stringify(v) } catch {
      for (const id in games) if (games[id].t < day('from', 0)) delete games[id]
      localStorage['hex.games'] = JSON.stringify(games); localStorage['hex.' + k] = JSON.stringify(v)
    }
  }
  const games = load('games', {})   // 对局编号 → { t 开始时间, bad 重开, ps 十个人 }
  const ids = load('ids', {})       // 游戏名#编号 → { u 不变的 openid, last/floor 上次拉到哪 }。改名后旧名字仍然认得
  const quiet = load('quiet', {})   // 游戏名#编号 → 上次发现他隐藏了战绩或者搜不到的时间
  // 名单、起止时间、已有的局都以网页为准，谁来更新都一样。edited：在这里改过名单或时间，发布时才带上
  let board, known, edited = false, read
  // 别人在网页上贴了对局 ID 等着补的（board.todo）。owed：该给个交代的编号。solved：查清了不算分的 → 公开的原因，发布时带过去
  const owed = new Set(), solved = new Map()
  // 回放文件和游戏客户端来的局缺几项（null），也在这里顺手补全，每局一次请求
  const pending = () => { const got = new Set(mine().map(r => r.id)); return [...(board.todo ?? []), ...board.rows.filter(r => r.five.some(p => p.includes(null)))].filter(x => /^\d{8,12}$/.test(x.id) && !x.say && !known.has(x.id) && !got.has(x.id) && !solved.has(x.id)).map(x => x.id).slice(0, 20) }

  const sleep = ms => new Promise(r => setTimeout(r, ms))
  let sent = 0                      // 这次发了多少请求。写进人机验证的提示里，别人截图过来就知道是一上来就拦，还是查多了才拦
  // 踩过的坑（2026-12-25）：战绩页没登录时只说「您未选定大区」，页面上根本没有登录按钮，按教程走到这里的人都卡住。
  // 登录按钮只在首页有，用的是 WeGame 公开的登录组件。这里在战绩页上弹同一个组件，扫码、输密码都在腾讯自己的框里，我们碰不到。
  // 第一次先试着恢复：账号多半没真退出，只是登录信息过期，首页一打开就是这么自动恢复的。恢复不了再弹框，只弹一次。
  // 点 × 它只是藏起来，不发 destroy，只发 show: { visible: false }；不接这个，我们的页面就再也不回来了
  // 返回 1 恢复了，2 本人登录好了，3 没成
  const signIn = async tried => {
    try {
      if (!window.WeGameLogin) await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: 'https://wegame.gtimg.com/g.55555-r.c4663/lib/login-sdk/wegame-login.desktop.js', onload: ok, onerror: no })))
      const sdk = window.WeGameLogin
      if (!tried && sdk.isLogin() && await sdk.checkLogin().then(() => true, () => false)) return 1
      host.style.display = 'none'                         // 我们的页面盖在最上面，不让开就看不到登录框
      return await new Promise(done => { const box = sdk.createWeGameLogin({ lang: 'zh-CN' }); box.on('success', () => done(2)); box.on('show', e => { if (!e.visible) { box.destroy(); done(3) } }) })
    } catch { return 3 } finally { host.style.display = '' }
  }
  let cut = false                   // 正在从头查的时候有人贴了对局 ID：停下，先查他要的
  const api = async (fn, body) => {
    for (let i = 1, asked = 0; ; i++) {
      if (cut) throw Error('')
      await sleep(700)              // 别调快：实测 450 毫秒一次、一小时内反复全量更新，WeGame 就要求人机验证（8000022）
      let code = '网络错误'; sent++
      try {
        const r = await (await fetch('/api/v1/wegame.pallas.game.LolBattle/' + fn, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'trpc-caller': 'wegame.pallas.web.LolBattle' },
          body: JSON.stringify({ ...body, from_src: 'lol_helper' }),
        })).json()
        code = +r.result.error_code
        if (code === 0) return r
      } catch {}
      if ([8000102, 8025004, 8025009, 8000120].includes(code)) {
        if (asked < 2 && (asked = await signIn(asked)) < 3) { i = 0; continue }          // 登录好了，接着查刚才那一步
        $('login').hidden = false; throw Error('WeGame 没登录或登录过期了。点「重新查」会再弹一次登录框。\n弹不出来就点「去首页登录」，在首页右上角登录，好了回到这个标签页点「重新查」。')
      }
      // 8000022 的原话是「请进行人机校验后，刷新重试」：不是查太多，验证完马上能接着查，第一次用的人也会碰上。
      // 踩过的坑（2026-12-24）：这里以前写「嫌查得太多，半小时后再来」并真的锁半小时，几个第一次用的人就此放弃。
      // 验证必须本人在 WeGame 自己的页面上做，不要在这里代做或绕过
      if (code === 8000022) { $('verify').hidden = false; throw Error(`WeGame 要你先过一次人机验证，过了就能接着查，不用等。\n点「去验证」，在新开的页面里完成弹出来的验证，再回到这个标签页点「重新查」。\n没弹出来，就在那个页面右上角搜一下自己的名字。\n（第 ${sent} 次请求被拦，正在${{ SearchPlayer: '搜人', GetBattleList: '读战绩列表' }[fn] ?? '读对局详情'}）`) }
      if ([8000009, 8000021].includes(code)) return { hidden: true }
      if (i === 3 || [8000004, 8000023].includes(code)) return { code }
      await sleep(1500 * i)
    }
  }

  // 从客户端复制名字会带上看不见的方向控制符；中文输入法容易打出全角 ＃ ＝
  const people = () => $('list').value.replace(/[\u200e\u200f\u2066-\u2069]/g, '').replaceAll('＃', '#').replaceAll('＝', '=')
    .split('\n').map(l => l.split('=').map(s => s.trim())).filter(([id]) => id.includes('#'))
    .map(([id, who]) => { id = id.split('#').map(s => s.trim()).join('#'); return { id, who: who || id } })

  // 趣味榜的数字按固定顺序存成数组，省地方。改顺序要连 index.html 的 EXTRA、上面的 fromClient 一起改；加字段要改 WIDTH，旧局才会重新补
  const WIDTH = 14
  const extra = p => [...[p.championId, p.championsKilled, p.numDeaths, p.assists, p.goldEarned, p.timeCcingOthers, p.quadraKills, p.pentaKills,
    +p.battleHonour?.isMvp ? 1 : +p.battleHonour?.isSvp ? 2 : 0, p.totalHealthToMate, p.totalTimeSpentDead, p.turretsKilled].map(v => +v || 0),
    slots(p, 'item', 6, 0), slots(p, 'playerAugment', 6, 1)]
  // u 只要是真实的 openid 就行，不必打过这一局（2026-12-24 实测：没打过的人去查，十个人的数据一模一样）
  const raw = async (id, u) => (await api('GetBattleDetail', { account_type: 2, area: AREA, id: u, game_id: id })).battle_detail
  const detail = async (id, u) => pack(await raw(id, u))
  function pack(d) {
    const ps = d?.player_details?.map(p => ({
      u: p.openid, n: decodeURIComponent(p.tagName || p.name), team: +p.teamId, win: p.win === 'Win',
      dmg: +p.totalDamageToChampions, taken: +p.totalDamageTaken, x: extra(p),
    }))
    if (ps?.length !== 10 || ps.some(p => !(p.dmg >= 0 && p.taken >= 0))) return null
    // 趣味数据只给算分的那一队留，不然浏览器很快存满。名字也认：搜索搜不到的人，这时还不知道他的 openid
    const listed = roster(p => p.id), names = new Set(people().map(p => p.id)), ours = p => listed.has(p.u) || names.has(p.n)
    for (const p of ps) if (!ps.every(q => q.team !== p.team || ours(q))) { p.combo = [p.x[0],p.x[13]]; delete p.x }
    return { ps, sec: +d.game_time_played || 0 }
  }

  const openids = () => new Map(Object.values(games).flatMap(g => g.ps.map(p => [p.n, p.u])))
  const all = () => Object.entries(games).map(([id, g]) => ({ id, ...g }))
  const roster = pick => {                                // openid → 称呼或编号
    const byName = openids(), m = new Map()
    for (const p of people()) { const u = ids[p.id]?.u ?? byName.get(p.id); if (u) m.set(u, pick(p)) }
    return m
  }

  // 第一次用的人，浏览器里一个 openid 都没有。挨个搜名单要连着搜三十多次，所以只搜一个，
  // 再读网页上他打过的旧局，一局最多认出另外四个人（2026-12-24 的数据：读 10 到 12 局就认全 30 人）。
  // need：还没认出来的人。读过一局还对不上的（改了名）就划掉，留给搜索，不然会把他的旧局挨个读一遍。shut：隐藏了战绩，用他的号读不到详情
  async function meet(need, shut) {
    for (;;) {
      const [best] = board.rows.filter(r => known.has(r.id)).map(r => {
        const five = r.five.map(p => p[0])
        return { id: r.id, five, by: five.find(n => ids[n] && !shut.has(n)), more: five.filter(n => need.has(n)).length }
      }).filter(x => x.by && x.more).sort((a, b) => b.more - a.more)
      if (!best) return
      const got = await detail(best.id, ids[best.by].u)
      if (!got) { shut.add(best.by); continue }
      for (const p of got.ps) if (need.has(p.n)) ids[p.n] = { u: p.u }
      for (const n of best.five) need.delete(n)
    }
  }

  const until = () => $('to').value ? day('to', 1) : Infinity
  const mine = () => toSite(score(all(), roster(p => p.id), day('from', 0), until()))
  const fresh = () => mine().filter(r => !known.has(r.id)).length

  // 从头普查：网址带 ?hex=all 才有（README「从头普查」）。每个人从开赛日翻起，不管上次查到哪；差一两个人不在名单的局也读详情，好看出谁忘了报名。
  // 不做成按钮：一次五百多个请求，谁都来点会触发人机验证。读过的战绩列表留在 pages 里，中途要验证或断网，点「重新查」接着查，不从头再来
  const sweep = new URLSearchParams(location.search).get('hex') === 'all', pages = new Map()
  async function update() {
    const list = people(), floor = day('from', 0), out = [], began = Date.now(), found = new Map(), notes = [], done = [], need = new Set(list.map(p => p.id).filter(id => !ids[id])), shut = new Set()
    let failed = 0, whole = true; sent = 0
    // 平均每五次有一次悄悄多往前看一天，补上平时漏掉的局（已有的局不重读详情）。界面上不提，也不给按钮：群主要傻瓜式的。
    // 踩过的坑（2026-12-25）：以前是从开赛日看起，开赛三天就要一百多次请求、两分多钟，而且一天比一天慢，群主说「越来越慢」。
    // 还试算过平时只问一部分人（一局五个人，问到一个就能发现）：隔三小时以上才更新时会漏掉新凑的队，所以没用
    // 用随机就不用找地方存「大家一共查了几次」。第一次用的人不抽：他本来就要多花十几次请求认人，再多看一天更容易撞上人机验证
    const full = sweep || Object.keys(ids).length > 0 && Math.random() < 1 / 5
    try {
      for (const [i, p] of list.entries()) {
        say(`正在读战绩列表：${p.who.split('#')[0]}`, i / list.length / 2)
        // 隐藏了战绩的、搜不到的，问了也是白问，一天只问一次。他们的局照样从队友的记录里认
        if (!full && Date.now() - quiet[p.id] < DAY) { p.lost = !ids[p.id]; continue }
        delete quiet[p.id]
        if (!ids[p.id]) await meet(need, shut)
        if (!ids[p.id]) {
          const r = await api('SearchPlayer', { nickname: p.id })
          const hit = r.players?.find(x => +x.area === AREA && +x.tag_num === +p.id.split('#')[1])
          const u = hit?.openid ?? openids().get(p.id)    // 搜索偶尔搜不到真实存在的人，从同局队友的记录里认
          if (!u) { p.lost = true; quiet[p.id] = Date.now(); continue }
          ids[p.id] = { u }; need.delete(p.id)
        }
        const me = ids[p.id]
        // 自己上次、或者网页上（别人）已经完整查到的时间之前，不用再看。多看 1 小时（从上次查全的时间往前算，不是从现在往前算），补上当时还没打完或还没出数据的局。
        // 112 局里最长 33 分钟，所以半小时不够；1 小时和半小时花的请求一样多，一页就有 10 局
        // 名单里带 t（加进来的时间）的是直接改 data.json 加的新人：上次查全时还没有他，要从头查一遍，不然他以前的局全漏
        const covered = floor >= board.from && board.list.some(x => x.id === p.id && !(x.t > board.read)) ? board.read ?? 0 : 0
        const since = sweep ? floor : Math.max(floor, Math.max(me.floor <= floor ? me.last : 0, covered) - 36e5 - (full ? DAY : 0))
        for (let offset = 0; ; offset += 10) {            // 一次最多 10 局，要 20 局会报错
          const page = me.u + offset, r = pages.get(page) ?? await api('GetBattleList', { account_type: 2, area: AREA, id: me.u, count: 10, filter: '', offset })
          if (sweep && r.battles) pages.set(page, r)
          if (r.hidden) { quiet[p.id] = Date.now(); notes.push(`${p.who} 隐藏了战绩，已从队友的记录里补`); break }
          if (!r.battles) { whole = false; notes.push(`${p.who} 的战绩没读完（${r.code}），再更新一次`); break }
          for (const b of r.battles) {
            if (!QUEUES.has(+b.game_queue_id) || +b.game_start_time < since) continue
            const g = found.get(b.game_id) ?? { b, u: me.u, seen: new Set() }
            g.seen.add(p.id); found.set(b.game_id, g)
          }
          if (!r.battles.length || r.battles.some(b => +b.game_start_time < since)) { done.push(me); p.read = since; break }
        }
      }
      // 五个人都在名单里的局，必定出现在每个读得到的人的列表里。所以「看见这局的人」加上「这个时间读不到的人」
      // （隐藏了战绩、没读完、或只看了更晚的）凑不满五个，就不可能有效，不用查详情。隐藏的人越少，省得越多
      const possible = g => g.seen.size + list.filter(p => !g.seen.has(p.id) && !(p.read <= +g.b.game_start_time)).length >= 5
      const todo = [...found].filter(([id, g]) => !games[id] && !known.has(id) && (+g.b.team_made_size === 5 || g.seen.size > 1) && (possible(g) || sweep && g.seen.size > 2))
      for (const [i, [id, g]] of todo.entries()) {
        say(`正在读对局详情：第 ${i + 1} 局，共 ${todo.length} 局`, .5 + i / todo.length / 2)
        const t = +g.b.game_start_time
        if (+g.b.was_early_surrender) { games[id] = { t, bad: 1, ps: [] }; continue }
        const got = await detail(id, g.u)
        if (!got) { failed++; continue }
        games[id] = { t, bad: 0, ...got }
        if (i % 20 === 19) save('games', games)
      }
      // 旧版书签只存了伤害和承伤。趣味榜要的击杀、经济、英雄等，在这里给有效局补上，每局只补一次
      const thin = [...new Set(score(all(), roster(p => p.who), floor).rows.filter(r => r.row[0].x?.length !== WIDTH && !known.has(r.id)).map(r => r.id))]
      const open = new Set(done.map(me => me.u))           // 用读得到战绩的人去查，隐藏了战绩的人查不到
      for (const [i, id] of thin.entries()) {
        say(`正在补趣味榜的数据：第 ${i + 1} 局，共 ${thin.length} 局`, i / thin.length)
        const got = await detail(id, (games[id].ps.find(p => open.has(p.u)) ?? games[id].ps[0]).u)
        if (got) Object.assign(games[id], got); else notes.push(`有一局的趣味数据没补上，再更新一次会补`)
      }
      if (!failed) for (const me of done) Object.assign(me, { last: began, floor })
      if (!failed && whole) read = began                   // 发布时告诉网页「到这一刻为止都查全了」，下一个人就只用查之后的
      const names = [...openids().keys()]
      for (const p of list.filter(p => p.lost && !names.includes(p.id))) {
        // 踩过的坑：平假名 べ 和片假名 ベ 肉眼分不出，名单里打错一个字，这个人的局就全不算。编号一样的多半就是他
        const near = names.filter(n => n.split('#')[1] === p.id.split('#')[1])
        notes.push(`查不到：${p.id}（${near.length ? `真名是不是 ${near.join(' 或 ')}？复制到白名单里换掉` : '名字或编号不对，或不在艾欧尼亚'}）`)
      }
      if (!failed && whole) { save('ran', Date.now()); pages.clear() }          // 查全了就扔掉，再点「重新查」要看得到新打的局
      out.push(failed || !whole ? `有 ${failed || '几'} 局没读到，等一会儿点「重新查」会补上。` : '')
      await look(pending(), out)
      if (sweep) out.push(absent())
      finish(out.filter(Boolean).join('\n'))
    } catch (e) { finish([...out, e.message].filter(Boolean).join('\n')) }
    finally { save('games', games); save('ids', ids); save('quiet', quiet); $('notes').textContent = notes.join('\n'); render() }
  }

  // 队里三四个人在名单上、剩下的不在：这些人可能是参赛但没报名的。名字只显示在这个页面上，不发出去
  function absent() {
    const listed = roster(p => p.id), n = {}
    for (const g of Object.values(games)) if (!g.bad && g.t >= day('from', 0) && g.t < until()) for (const team of [100, 200]) {
      const out5 = g.ps.filter(p => p.team === team && !listed.has(p.u))
      if (out5.length === 1 || out5.length === 2) for (const p of out5) n[p.n] = (n[p.n] ?? 0) + 1
    }
    const top = Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 20)
    return `普查完了，一共 ${sent} 次请求。` + (top.length ? `\n和三四个名单里的人同队、自己不在名单上的：${top.map(([who, k]) => `${who}（${k} 局）`).join('、')}` : '')
  }

  // 输入框必须是 textarea：单行的 input 会吃掉换行，一行一个贴进来会粘成一串数字。
  // 只查贴进来的这几局，一局一次请求。补漏用：不用知道是谁打的，五个人都隐藏了战绩也查得到
  async function only(want) {
    const out = []; sent = 0
    try { await look(want, out); finish(out.join('\n')) } catch (e) { finish([...out, e.message].join('\n')) }
    finally { save('games', games); save('ids', ids); render() }
  }
  // 逐局写进 out，中途出错前面的结果还在
  async function look(want, out) {
    const when = t => new Date(t).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    if (!want.length) return
    let u = (Object.values(ids).find(x => x.last) ?? Object.values(ids)[0])?.u          // 先用读得到战绩的人，隐藏了战绩的查不到
    for (const p of u ? [] : people()) {                 // 第一次用，一个 openid 都没有：搜到一个就够
      say('正在准备…', 0)
      const hit = (await api('SearchPlayer', { nickname: p.id })).players?.find(x => +x.area === AREA && +x.tag_num === +p.id.split('#')[1])
      if (hit) { ids[p.id] = { u: u = hit.openid }; break }
    }
    const strangers = ps => { const listed = roster(p => p.id); return [100, 200].map(team => ps.filter(p => p.team === team && !listed.has(p.u))).sort((a, b) => a.length - b.length)[0] }
    for (const [i, id] of want.entries()) {
      say(`正在查对局 ${id}`, i / want.length)
      // open：给公开的待补名单看的原因。名单外的人的名字只写在这个页面上，不发出去
      const no = (text, open = text) => { out.push(`${id}：${text}。`); if (owed.has(id) && open) solved.set(id, open) }
      if (known.has(id)) { no('网页上已经有了', ''); continue }
      let g = games[id]                                  // 这次更新刚读过、已经知道不算的，不再查一遍
      if (!g || !g.bad && !strangers(g.ps).length) {
        const d = await raw(id, u), t = +d?.game_start_time
        // 刚打完的局 WeGame 可能还没出数据，贴了不到一天的先不下结论，留给下一个人再查
        if (!t) { const since = board.todo?.find(x => x.id === id)?.t; no('查不到。看看是不是抄漏了数字，或者不是艾欧尼亚的', since && Date.now() - since > DAY ? '查不到，可能抄漏了数字，或者不是艾欧尼亚的' : ''); continue }
        if (!QUEUES.has(+d.game_queue_id)) { no('不是海克斯大乱斗，不算'); continue }
        g = +d.was_early_surrender ? { bad: 1, ps: [] } : pack(d)
        if (!g) { no('WeGame 给的数据不全，过一会儿再试', ''); continue }
        g = games[id] = { t, bad: 0, ...g }
      }
      const out5 = strangers(g.ps)
      if (g.t < day('from', 0) || g.t >= until()) no(`${when(g.t)} 开打，不在比赛时间里，不算`, '不在比赛时间里，不算')
      else if (g.bad) no('重开局，不算')
      else if (out5.length) no(`${when(g.t)} 开打，不算分，队里这些人不在名单上：${out5.map(p => p.n).join('、')}`, `不算分，队里有 ${out5.length} 个人不在名单上`)
      else no(`${when(g.t)} 开打，查到了，算分`, '')
    }
  }

  // ---- 界面。放在 shadow DOM 里，免得和 WeGame 的样式互相影响 ----
  const host = Object.assign(document.createElement('div'), { id: 'hex-board' })
  const root = host.attachShadow({ mode: 'open' })
  root.innerHTML = `<style>
    :host { all: initial; position: fixed; inset: 0; z-index: 2147483647; overflow: auto; color-scheme: dark; background: #010a13 radial-gradient(110% 700px at 50% 0, #0c2d44, transparent) no-repeat; color: #f0e6d2;
      font: 16px/1.6 "PingFang SC", "Microsoft YaHei", system-ui, sans-serif; --line: #1c2a35; --dim: #a09b8c; --hit: #4a3c10 }
    [hidden] { display: none !important }
    main { max-width: 1240px; margin: 0 auto; padding: 0 16px 40px } .top { max-width: 620px; margin: 0 auto; padding: 14vh 0 40px; text-align: center }
    h1 { font: 900 34px/1.2 "Songti SC", "STZhongsong", "Microsoft YaHei", serif; margin: 0 0 18px } h2 { font-size: 17px; margin: 32px 0 8px }
    progress { width: 100%; height: 10px; accent-color: #0ac8b9 } #say { white-space: pre-line; font-size: 19px; min-height: 3.2em }
    .bar { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center } .top .bar { justify-content: center }
    button { padding: 6px 16px; border: 1px solid #785a28; background: #0f2434; color: inherit; font: inherit; cursor: pointer } button:hover { border-color: #c8aa6e }
    #publish { padding: 14px 44px; border: 0; background: linear-gradient(#e8cf94, #b48a3c); color: #1d1200; font-size: 20px; font-weight: 700 } :focus-visible { outline: 2px solid #0ac8b9; outline-offset: 2px }
    #one { margin-top: 36px } textarea#gid { width: 300px; max-width: 100%; height: 62px; padding: 5px 12px; resize: vertical; border: 1px solid #785a28; background: #0a151d; color: inherit; font: inherit }
    .dim, summary { color: var(--dim) } summary { cursor: pointer } #notes { white-space: pre-line } textarea { width: 100%; height: 260px; box-sizing: border-box; font: inherit }
    .wrap { overflow-x: auto } table { border-collapse: collapse; width: 100%; font-size: 15px; font-variant-numeric: tabular-nums }
    th, td { padding: 6px 10px; border-bottom: 1px solid var(--line); text-align: right; white-space: nowrap }
    th { color: var(--dim); font-weight: 500 } .l { text-align: left } .total { font-weight: 700; font-size: 17px } .hit { background: var(--hit) }
  </style><main>
    <div class="top"><h1>知顺妹K博士杯</h1><progress id="bar" max="1"></progress><p id="say" role="status">正在读网页上的榜单…</p>
      <p><button id="publish" hidden>发布到网页</button></p>
      <div class="bar"><button id="login" hidden>去首页登录</button><button id="verify" hidden>去验证</button><button id="update" hidden>重新查</button><button id="foes">回查对手</button><button id="sendFoes" hidden>仅发布对手</button><button id="close">关闭</button></div>
      <form id="one"><p class="dim">漏了哪一局？把对局 ID 贴进来，只查那一局。</p><div class="bar"><textarea id="gid" maxlength="100" inputmode="numeric" placeholder="多个 ID 用单个空格隔开" aria-label="对局 ID"></textarea><button>查这局</button></div></form></div>
    <details><summary>管理员：改名单、备份、看明细</summary>
      <div class="bar"><label>从 <input type="datetime-local" id="from"></label><label>到 <input type="date" id="to"></label>
        <button id="copy">复制文字版</button><button id="backup">备份</button><button id="restore">恢复</button><input type="file" id="file" accept=".json" hidden></div>
      <p id="notes" class="dim"></p>
      <h2>白名单（<span id="count"></span> 人）</h2>
      <p class="dim">一行一个：游戏名#编号。想显示别的称呼就写 游戏名#编号=称呼；小号写同一个称呼，分数会合并。改完点「重新查」，再发布。</p><textarea id="list"></textarea>
      <h2>这个浏览器里存着的局</h2><p class="dim" id="note"></p>
      <div class="wrap"><table id="rank"></table></div>
      <p class="dim">每格是 伤害 / 承伤，得分的人有底色。</p>
      <div class="wrap"><table id="games"></table></div></details></main>`
  const $ = id => root.getElementById(id)
  const say = (text, part) => { $('say').textContent = text; $('bar').hidden = part == null; if (part != null) $('bar').value = part }
  const td = (text, cls = '', tag = 'td') => Object.assign(document.createElement(tag), { textContent: text, className: cls })
  const tr = cells => { const r = document.createElement('tr'); r.append(...cells); return r }
  const head = names => tr(names.map(([n, c]) => td(n, c, 'th')))
  const day = (id, add) => { const v = $(id).value, d = new Date(v.includes('T') ? v : v + 'T00:00'); d.setDate(d.getDate() + add); return +d }
  let text = ''
  // 查完了或者出错了：说清楚结果，有没发布过的局就亮出「发布」
  const finish = trouble => {
    const n = fresh(), m = solved.size; $('publish').hidden = !n && !edited && !m; $('update').hidden = false
    say([trouble, n ? `有 ${n} 局${trouble ? '还没发布' : '新的'}。点「发布到网页」，大家就能看到。` : m ? `有 ${m} 局别人贴的查清了，不算分。点「发布到网页」，贴的人就能看到原因。` : trouble ? '' : '没有新的对局，网页已经是最新的。'].filter(Boolean).join('\n'))
  }

  function render() {
    const { rank, rows, skipped } = score(all(), roster(p => p.who), day('from', 0), $('to').value ? day('to', 1) : Infinity)
    $('count').textContent = people().length
    $('note').textContent = `有效 ${rows.length} 局。未计入：重开 ${skipped.remake} 局，队里有非白名单的人 ${skipped.outsider} 局。`
    $('rank').replaceChildren(
      head([['名次'], ['玩家', 'l'], ['总分'], ['场次'], ['场均'], ['伤害第一'], ['伤害第二'], ['承伤第一']]),
      ...rank.map(r => tr([td(r.no), td(r.who, 'l'), td(r.pts, 'total'), td(r.n), td((r.pts / r.n).toFixed(2)), td(r.first), td(r.second), td(r.tank)])))
    $('games').replaceChildren(
      head([['时间', 'l'], ['胜负', 'l'], ['玩家（按伤害从高到低）', 'l'], [''], [''], [''], ['']]),
      ...rows.map(g => tr([
        td(new Date(g.t).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }), 'l'),
        td(g.win ? '胜' : '负', 'l'),
        ...g.row.map(p => td(`${p.who.split('#')[0]} ${p.dmg} / ${p.taken}${p.pts ? ` +${p.pts}` : ''}`, p.pts ? 'l hit' : 'l')),
      ])))
    text = [`知顺妹K博士杯（${rows.length} 局）`, ...rank.map(r => `${r.no} ${r.who} ${r.pts}分 ${r.n}场`)].join('\n')
  }

  $('from').onchange = $('to').onchange = $('list').onchange = () => { if (!$('from').value) return; edited = true; $('publish').hidden = false; render() }
  $('update').onclick = async () => {
    window.hexBusy = host; $('update').hidden = $('publish').hidden = $('login').hidden = $('verify').hidden = true
    await update(); window.hexBusy = null
  }
  $('gid').oninput = () => { const v = $('gid').value.replace(/[^0-9]+/g, ' ').trimStart(); if (v !== $('gid').value) $('gid').value = v }      // 只收数字和空格，和 store.js 的 digits 一样
  $('one').onsubmit = async e => {
    e.preventDefault()
    const want = [...new Set($('gid').value.match(/\d+/g))].filter(id => /^\d{8,12}$/.test(id)).slice(0, 20)             // 前面带 HN1_ 之类的也认
    if (!want.length) return say('没看到对局 ID。它是 11 位左右的数字，多个 ID 用单个空格隔开。')
    if (window.hexBusy) { cut = true; while (window.hexBusy) await sleep(100); cut = false }
    window.hexBusy = host; $('update').hidden = $('publish').hidden = $('login').hidden = $('verify').hidden = true
    await only(want); $('gid').value = ''; window.hexBusy = null
  }
  $('copy').onclick = async () => { await navigator.clipboard.writeText(text); say('已复制，可以直接粘到群里。') }
  const opponents = () => JSON.parse(localStorage.getItem('hex-foes-'+board.from) || '{}')
  const foeRows = () => {
    const saved = opponents()
    return board.rows.flatMap(g=>{
      const foes = saved[g.id+':'+g.team]
      return !g.foes && foes?.length===5 && foes.every(x=>Array.isArray(x) && x.length===2 && Number.isInteger(x[0]) && Array.isArray(x[1]) && x[1].every(Number.isInteger)) ? [{...g,foes}] : []
    })
  }
  function offerFoes() {
    const n = foeRows().length
    $('sendFoes').hidden = !n
    $('sendFoes').textContent = '仅发布对手（'+n+' 局）'
  }
  $('foes').onclick = async () => {
    if (!board || window.hexBusy) return say('请等当前查询结束。')
    const u = Object.values(ids).find(x=>x.last && x.u)?.u
    if (!u) return say('请先重新查一次战绩。')
    window.hexBusy = host
    $('update').hidden = true
    const key = g => g.id+':'+g.team
    const cache = 'hex-foes-'+board.from
    try {
      const saved = JSON.parse(localStorage.getItem(cache) || '{}')
      const {foes} = await (await fetch(SITE+'year/lucky.json',{cache:'no-cache'})).json()
      const todo = board.rows.filter(g=>!g.foes && !foes?.[key(g)] && !saved[key(g)])
      for (const [i,g] of todo.entries()) {
        say('正在回查对手 '+(i+1)+' / '+todo.length,i/todo.length)
        const d = await raw(g.id,u)
        const ps = d?.player_details || []
        const side = ps.filter(p=>+p.teamId===g.team)
        const fingerprint = side.map(p=>[+p.championId,+p.totalDamageToChampions,+p.totalDamageTaken]).sort().join()
        const other = ps.filter(p=>+p.teamId===300-g.team).map(p=>[+p.championId,slots(p,'playerAugment',6,1)])
        if (fingerprint!==g.five.map(p=>[p[5],p[1],p[2]]).sort().join() || other.length!==5 || other.some(([h,a])=>!h || !a.length)) continue
        saved[key(g)] = other
        localStorage.setItem(cache,JSON.stringify(saved))
      }
      offerFoes()
      const url = URL.createObjectURL(new Blob([JSON.stringify(saved)]))
      Object.assign(document.createElement('a'),{href:url,download:'海克斯对手.json'}).click()
      say('已导出 '+Object.keys(saved).length+' 局对手数据。')
    } catch(e) { say(e.message+' 再点回查对手可继续。') }
    finally { window.hexBusy = null; $('update').hidden = false }
  }
  $('backup').onclick = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ list: $('list').value, ids, games })]))
    Object.assign(document.createElement('a'), { href: url, download: `海克斯记分备份-${new Date().toLocaleDateString('sv')}.json` }).click()
  }
  // 不在 WeGame 的页面里直接写：合并、去重、写修改记录都在排行榜网页里。所以把它开出来，把数据递给它，由它自己写。
  // 只发有效局：名单外的人的名字、所有人的 openid 都不会离开这个浏览器
  $('sendFoes').onclick = () => publishRows({rows:foeRows()})
  $('publish').onclick = () => publishRows()
  function publishRows(patch) {
    const origin = new URL(SITE).origin, w = window.open(SITE + '?' + Date.now() + '#publish')          // 带个时间，免得打开的是浏览器缓存里十分钟前的旧网页
    if (!w) return say('浏览器拦住了新窗口。在地址栏右边允许弹出窗口，再点一次「发布到网页」。')
    let heard = false
    const hand = e => {
      if (e.origin !== origin || e.source !== w) return
      if (e.data?.hex) heard = !/^正在|^GitHub 半天/.test(e.data.hex)
      if (e.data?.hex) return say(e.data.hex)              // 排行榜网页说的真实结果：正在发布、已发布、没权限……
      if (e.data !== 'hex-ready') return
      w.postMessage(patch || { rows: mine(), ...(solved.size && { solved: [...solved] }), ...(read && { read }), ...(edited && { from: day('from', 0), to: $('to').value ? day('to', 1) : 0, list: people() }) }, origin)
      say('正在发布，还没好。看到「已发布」才算完成，先别关新开的那个标签页。')
      setTimeout(() => { if (!heard) say('等了三分钟还没有结果。先去积分榜网页看「更新于」变了没有：变了就是发布好了，没变就再点一次「发布到网页」。') }, 18e4)
    }
    addEventListener('message', hand)
  }
  $('restore').onclick = () => $('file').click()
  $('file').onchange = async () => {                      // 合并而不是覆盖，所以两个人各拉各的也能并到一起
    try {
      const b = JSON.parse(await $('file').files[0].text())
      Object.assign(games, b.games)
      for (const [id, x] of Object.entries(b.ids)) ids[id] ??= { u: x.u }
      save('games', games); save('ids', ids); render(); finish('已恢复。')
    } catch { say('这个文件不是记分备份。') }
  }
  $('login').onclick = () => { open('https://www.wegame.com.cn/home/') }       // 没真退出的话，打开首页登录就自己恢复了
  $('verify').onclick = () => { open('https://www.wegame.com.cn/helper/lol/v2/index.html#/life/history') }   // 「历史战绩」一打开就读战绩，WeGame 会自己弹验证框。默认的「资讯」页不读，不会弹
  $('close').onclick = () => host.remove()
  document.documentElement.append(host)

  try { board = await (await fetch(DATA, { cache: 'no-cache' })).json() } catch { return say('连不上积分榜网页。换个网络或者开代理，再点一次书签。') }
  // 从游戏客户端来的局少几项（null），不算「已有」，碰上了就用 WeGame 的补全
  offerFoes()
  known = new Set(board.rows.filter(r => r.five[0].length === WIDTH + 5 && !r.five[0].includes(null)).map(r => r.id))
  for (const x of board.todo ?? []) if (!x.say) owed.add(x.id)
  const local = t => new Date(t - new Date(t).getTimezoneOffset() * 6e4).toISOString()
  $('from').value = local(board.from).slice(0, 16); $('to').value = board.to ? local(board.to - DAY).slice(0, 10) : ''
  $('list').value = board.list.map(p => p.who === p.id ? p.id : p.id + '=' + p.who).join('\n')
  render()
  // 自动开始，省得再点一下。半小时内自己查过、或者有任何人发布过，就不自动查：少查是不触发人机验证的唯一正路。
  // 不要去打乱查询顺序、装成真人（2026-12-24 有人提过）：那是躲检测，出了事是大家的账号担着
  // 要「发布过」而且「查全过」才算更新过：只贴了一局、拖了一个回放的，不能让后面的人以为不用查了
  const ago = Math.round((Date.now() - Math.max(load('ran', 0), Math.min(board.updated ?? 0, board.read ?? Infinity))) / 6e4)
  if (ago >= 30 || sweep) return $('update').onclick()
  // 刚更新过，但有人贴了对局 ID 等着：只查那几局
  const want = pending()
  if (want.length) { $('gid').value = want.join(' '); return $('one').onsubmit({ preventDefault() {} }) }
  finish(`${ago < 1 ? '刚刚' : ago + ' 分钟前'}才更新过，不用再查。刚打完新的一局，就点「重新查」。`)
}
