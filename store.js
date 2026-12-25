// 读写数据仓库（…-data）。榜单网页用它发布，更新页用它看修改记录、恢复旧版本
export const REPO = `${location.hostname.split('.')[0]}/${location.pathname.split('/')[1]}`          // catofkili.github.io/仓库名/
const call = async (path, accept = 'application/vnd.github+json', method = 'GET', body) => {
  const r = await fetch(`https://api.github.com/repos/${REPO}-data/${path}`, {
    // 踩过的坑（2026-12-24）：没设超时。群主说发布卡住，查了 GitHub 其实已经写进去了，多半是回复丢在半路，网页就一直干等
    method, cache: 'no-store', signal: AbortSignal.timeout(3e4), headers: { Accept: accept, ...(localStorage.ghToken && { Authorization: 'Bearer ' + localStorage.ghToken }) }, body: body && JSON.stringify(body),
  })
  if (!r.ok) throw r.status
  return r.json()
}
// 谁打开网页都能更新（群主 2026-12-25 定的）。写入用的钥匙是公开的，由数据仓库的 Actions 放在 key.txt 里，每次写之前现拿，换了钥匙不用通知任何人。
// 拿不到时用这个浏览器以前存过的。钥匙不能提交进仓库：GitHub 会扫描公开仓库，扫到就自动作废
export const grant = async () => {
  try { const key = (await (await fetch(`/${REPO.split('/')[1]}-data/key.txt`, { cache: 'no-cache', signal: AbortSignal.timeout(3e4) })).text()).trim(); if (/^github_pat_\w+$/.test(key)) localStorage.ghToken = key } catch {}
  return !!localStorage.ghToken
}
export const NOKEY = '发布钥匙失效了，找管理员换一把。'
const base64 = text => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(new Blob([text])) })

// 默认格式超过 1 MB（约三千局）会读不到，object 和 raw 格式能到 100 MB，所以分两次取。先取 sha：之后有人抢先写了，PUT 会报 409，不会盖掉别人的
export const sha = async () => (await call('contents/data.json', 'application/vnd.github.object+json')).sha
export const read = (ref = '') => call('contents/data.json' + (ref && '?ref=' + ref), 'application/vnd.github.raw+json')
export const write = async (data, message, sha) => { await call('contents/data.json', undefined, 'PUT', { message, sha, content: await base64(JSON.stringify(data)) }); keep(data) }
// 写成功的这一份在自己浏览器里留着：GitHub 要一分钟左右才换上新的 data.json，这期间自己刷新、切到别的标签页，都先看这一份（index.html 的 refresh）
export const keep = data => { try { localStorage.hexNew = JSON.stringify(data) } catch { delete localStorage.hexNew } }
export const history = async () => (await call('commits?path=data.json&per_page=50')).map(c => ({ ref: c.sha, before: c.parents[0]?.sha, t: Date.parse(c.commit.committer.date), text: c.commit.message.split('\n')[0] }))

// 两版数据差在哪。发布时写进提交说明；看修改记录时再现算一遍，因为说明可以乱写，数据骗不了人
export function changes(a, b) {
  const rows = x => new Map((x.rows ?? []).map(r => [r.id + ':' + r.team, r])), was = rows(a), now = rows(b), short = p => p.id.split('#')[0]
  const core = r => JSON.stringify([r.t, r.win, r.five.map(p => p.slice(0, 5))]), both = [...now].filter(([k]) => was.has(k)).map(([k, r]) => [was.get(k), r])
  const altered = both.filter(([x, y]) => core(x) !== core(y)), filled = both.filter(([x, y]) => core(x) === core(y) && JSON.stringify(x) !== JSON.stringify(y)).length
  const missing = (x, y) => (x.list ?? []).filter(p => !(y.list ?? []).some(q => q.id === p.id)).map(short).join('、')
  const fresh = [...now.keys()].filter(k => !was.has(k)).length, gone = [...was.keys()].filter(k => !now.has(k)).length, joined = missing(b, a), left = missing(a, b)
  const past = new Map((a.todo ?? []).map(x => [x.id, x])), asked = (b.todo ?? []).filter(x => !x.say && (!past.has(x.id) || past.get(x.id).say)).length, told = (b.todo ?? []).filter(x => x.say && past.get(x.id)?.say !== x.say).length
  return [fresh && `新增 ${fresh} 局`, gone && `删掉 ${gone} 局`, altered.length && `改了 ${altered.length} 局旧数据`, filled && `补全 ${filled} 局的趣味数据`,
    joined && `名单加了 ${joined}`, left && `名单去掉 ${left}`, (a.from !== b.from || a.to !== b.to) && '改了起止时间',
    !joined && !left && JSON.stringify(a.list) !== JSON.stringify(b.list) && '改了称呼或名单顺序',
    asked && `记下 ${asked} 局待补`, told && `查清 ${told} 局待补的，不算分`].filter(Boolean).join('，')
}

// ---- 贴对局 ID：贴的人不用登录 WeGame，先记进 data.json 的 todo，下一个用书签更新的人顺手查掉 ----
// todo 一项是 { id, t 贴的时间, say 查完的结论 }。没有 say、也不在榜上，就是还等着。say 会公开，所以不能写名单外的人的名字
// 发布时合并 todo：said 是这次查出来的 [编号, 结论]。again：名单或时间改过，以前「不算」的要重查。有结果的只留最近 30 局
export const settle = (todo = [], said, have, again) => {
  const now = new Map(said), all = todo.filter(x => !have.has(x.id)).map(({ id, t, say }) => ({ id, t, say: now.get(id) ?? (again ? undefined : say) })), keep = new Set(all.filter(x => x.say).slice(-30))
  return all.filter(x => !x.say || keep.has(x))
}
// 输入框只收数字和空格，最多 100 个字符。别的字符换成空格而不是删掉：删掉的话 HN1_116… 会变成 1116…，一行一个贴进来会粘成一串
// 这只挡得住从输入框进来的。谁都能直接改 data.json，所以读 todo 的地方（这里的 show、hex.js 的 pending）都要再过一遍 isId，显示一律用纯文本
export const digits = text => text.replace(/[^0-9]+/g, ' ').trimStart().slice(0, 100)
export const isId = id => /^\d{8,12}$/.test(id)
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }

// 主页和更新页共用。返回一个函数：给它最新的 data.json，就把待补名单画出来
export const byId = (form, input, out) => {
  const box = el('details', { className: 'todo', hidden: true }); out.after(box)
  const tell = (text, look = '') => { out.hidden = false; out.className = 'tip ' + look; out.textContent = text }
  const fate = (x, have) => have.has(x.id) ? '已经在榜上了' : x.say || '已经记下了，等下次有人更新'
  let latest = { rows: [] }, busy = false
  // 自己贴过的，记三天，最多 20 局
  const asked = () => JSON.parse(localStorage.hexAsked ?? '[]').filter(x => isId(x.id) && Date.now() - x.t < 3 * 864e5)
  const remember = ids => { localStorage.hexAsked = JSON.stringify([...asked().filter(x => !ids.includes(x.id)), ...ids.map(id => ({ id, t: Date.now() }))].slice(-20)) }
  const show = board => {
    latest = board
    // 只列这个浏览器贴过的，别人贴的不关他的事（群主 2026-12-24 要求）。todo 里没有、榜上也没有，就是还等着：刚贴完读到的可能是一分钟前的旧数据
    const have = new Set((board.rows ?? []).map(r => r.id)), told = new Map((board.todo ?? []).map(x => [x.id, x]))
    const all = asked().map(x => told.get(x.id) ?? x), wait = all.filter(x => !x.say && !have.has(x.id)).length
    box.hidden = !all.length
    box.replaceChildren(el('summary', { textContent: '你贴的：' + [wait && `${wait} 局等着查`, all.length > wait && `${all.length - wait} 局有结果`].filter(Boolean).join('，') }),
      el('ul', {}, ...all.reverse().map(x => el('li', {}, have.has(x.id) ? el('a', { href: './#g/' + x.id, textContent: x.id }) : x.id, '：' + fate(x, have)))))
  }
  input.maxLength = 100; input.inputMode = 'numeric'
  input.oninput = () => { const v = digits(input.value); if (v !== input.value) input.value = v }
  form.onsubmit = async e => {
    e.preventDefault()
    const typed = digits(input.value).split(' ').filter(Boolean), all = [...new Set(typed.filter(isId))]
    if (!all.length) return tell('没看到对局 ID。它是 11 位左右的数字，多个 ID 用单个空格隔开。', 'bad')
    // 先跟网页上已经读到的比：都有了就直接说，一个请求都不发。真要记的，下面写之前还会拿最新的再比一遍
    const split = board => {
      const have = new Set((board.rows ?? []).map(r => r.id)), was = new Map((board.todo ?? []).map(x => [x.id, x]))
      // 「查不到」的可以再贴一次重查：可能是当时 WeGame 还没出数据
      const add = all.filter(id => !have.has(id) && (!was.has(id) || was.get(id).say?.startsWith('查不到')))
      return { add, miss: all.filter(id => !have.has(id)), wait: all.some(id => !have.has(id) && !was.get(id)?.say), rest: all.filter(id => !add.includes(id)).map(id => `${id}：${fate(was.get(id) ?? { id }, have)}。`) }
    }
    let known = split(latest)
    // 网页开着没关的话，「还等着」可能已经过时。重读一次静态的 data.json，没变的话服务器只回一句「没变」，不占 GitHub 接口的次数
    if (!known.add.length && known.wait) { try { show(await (await fetch(`/${REPO.split('/')[1]}-data/data.json`, { cache: 'no-cache' })).json()) } catch {} known = split(latest) }
    if (!known.add.length) { remember(known.miss); show(latest); input.value = ''; return tell(known.rest.join('\n'), 'good') }
    if (busy) return
    tell('正在记下…'); busy = true                          // 连点两下只记一次
    try { if (!await grant()) return tell(NOKEY, 'bad'); for (let i = 1; ; i++) try {
      const at = await sha(), old = await read(), now = split(old), rest = now.rest, add = now.add.map(id => ({ id, t: Date.now() }))
      // 有人乱贴一大堆的话，每个更新的人都要替他白查，容易撞上人机验证
      if (add.length && (old.todo ?? []).filter(x => !x.say).length + add.length > 60) return tell('等着查的太多了。先让人用 WeGame 更新一次，再来贴。', 'bad')
      const next = { ...old, todo: [...(old.todo ?? []).filter(x => !add.some(y => y.id === x.id)), ...add] }
      if (add.length) {
        await write(next, `${localStorage.hexMe ?? '未署名'}：${changes(old, next)}`, at)
      }
      tell('', 'good')
      if (add.length) out.append(`${add.length > 1 ? `这 ${add.length} 局` : '本次对局'}已被记录，下一次任意人`, el('a', { href: 'install.html', target: '_blank', rel: 'noopener', textContent: '使用 WeGame 更新' }), '数据时同步更新至网页。', rest.length ? '\n' : '')
      out.append(rest.join('\n'))
      remember(now.miss); input.value = ''; return show(next)
    } catch (code) {
      if ((code === 409 || typeof code !== 'number') && i < 4) continue      // 刚好有别人也在写，或者没等到回复（可能已经写进去了）：重读一遍再说
      if ([401, 403, 404].includes(code)) { delete localStorage.ghToken; return tell(NOKEY, 'bad') }
      return tell(code === 409 ? '没记上：刚好有别人也在更新。再点一次就好。' : '没记上，可能是连不上 GitHub。过一会儿再点一次。', 'bad')
    } } finally { busy = false }
  }
  return show
}
