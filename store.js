// 读写数据仓库（…-data）。榜单网页用它发布，更新页用它看修改记录、恢复旧版本
export const REPO = `${location.hostname.split('.')[0]}/${location.pathname.split('/')[1]}`          // catofkili.github.io/仓库名/
const call = async (path, accept = 'application/vnd.github+json', method = 'GET', body) => {
  const r = await fetch(`https://api.github.com/repos/${REPO}-data/${path}`, {
    method, cache: 'no-store', headers: { Accept: accept, ...(localStorage.ghToken && { Authorization: 'Bearer ' + localStorage.ghToken }) }, body: body && JSON.stringify(body),
  })
  if (!r.ok) throw r.status
  return r.json()
}
const base64 = text => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(new Blob([text])) })

// 默认格式超过 1 MB（约三千局）会读不到，object 和 raw 格式能到 100 MB，所以分两次取。先取 sha：之后有人抢先写了，PUT 会报 409，不会盖掉别人的
export const sha = async () => (await call('contents/data.json', 'application/vnd.github.object+json')).sha
export const read = (ref = '') => call('contents/data.json' + (ref && '?ref=' + ref), 'application/vnd.github.raw+json')
export const write = async (data, message, sha) => call('contents/data.json', undefined, 'PUT', { message, sha, content: await base64(JSON.stringify(data)) })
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
  const now = new Map(said), all = todo.map(({ id, t, say }) => ({ id, t, say: now.get(id) ?? (again ? undefined : say) })), open = x => !x.say && !have.has(x.id)
  const keep = new Set(all.filter(x => !open(x)).slice(-30))
  return all.filter(x => open(x) || keep.has(x))
}
const el = (tag, props, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e }

// 主页和更新页共用。返回一个函数：给它最新的 data.json，就把待补名单画出来
export const byId = (form, input, out) => {
  const box = el('details', { className: 'todo', hidden: true }); out.after(box)
  const tell = (text, look = '') => { out.hidden = false; out.className = 'tip ' + look; out.textContent = text }
  const fate = (x, have) => have.has(x.id) ? '已经在榜上了' : x.say || '等下次有人更新'
  const show = board => {
    // 刚贴完就刷新，读到的还是一分钟前的旧数据，看着像没记上。自己十分钟内贴的先补进来
    const have = new Set((board.rows ?? []).map(r => r.id)), mine = JSON.parse(localStorage.hexAsked ?? '[]').filter(x => Date.now() - x.t < 6e5)
    const all = [...(board.todo ?? []), ...mine.filter(x => !board.todo?.some(y => y.id === x.id))], wait = all.filter(x => !x.say && !have.has(x.id)).length
    box.hidden = !all.length
    box.replaceChildren(el('summary', { textContent: [wait && `${wait} 局等着查`, all.length > wait && `${all.length - wait} 局有结果`].filter(Boolean).join('，') }),
      el('ul', {}, ...all.reverse().map(x => el('li', {}, have.has(x.id) ? el('a', { href: './#g/' + x.id, textContent: x.id }) : x.id, '：' + fate(x, have)))))
  }
  form.onsubmit = async e => {
    e.preventDefault()
    const all = [...new Set(input.value.match(/\d{8,}/g))].slice(0, 20)
    if (!all.length) return tell('没看到对局 ID。它是一串十来位的数字。', 'bad')
    if (!localStorage.ghToken) return tell('这个浏览器还没有权限。先去群里点一下群链接，用这个浏览器打开，再回来点一次。', 'bad')
    tell('正在记下…')
    for (let i = 1; ; i++) try {
      const at = await sha(), old = await read(), have = new Set(old.rows.map(r => r.id)), was = new Map((old.todo ?? []).map(x => [x.id, x]))
      // 「查不到」的可以再贴一次重查：可能是当时 WeGame 还没出数据
      const add = all.filter(id => !have.has(id) && (!was.has(id) || was.get(id).say?.startsWith('查不到'))).map(id => ({ id, t: Date.now() }))
      const next = { ...old, todo: [...(old.todo ?? []).filter(x => !add.some(y => y.id === x.id)), ...add] }
      if (add.length) {
        await write(next, `${localStorage.hexMe ?? '未署名'}：${changes(old, next)}`, at)
        localStorage.hexAsked = JSON.stringify([...JSON.parse(localStorage.hexAsked ?? '[]').filter(x => Date.now() - x.t < 6e5), ...add])
      }
      const rest = all.filter(id => !add.some(x => x.id === id)).map(id => `${id}：${fate(was.get(id) ?? { id }, have)}。`)
      tell('', 'good')
      if (add.length) out.append(`${add.length > 1 ? `这 ${add.length} 局` : '本次对局'}已被记录，下一次任意人`, el('a', { href: 'install.html', target: '_blank', rel: 'noopener', textContent: '使用 WeGame 更新' }), '数据时同步更新至网页。', rest.length ? '\n' : '')
      out.append(rest.join('\n'))
      input.value = ''; return show(next)
    } catch (code) {
      if (code === 409 && i < 4) continue                 // 刚好有别人也在写，重读一遍再写
      if ([401, 403, 404].includes(code)) { delete localStorage.ghToken; return tell('群链接失效了，找管理员要一条新的。', 'bad') }
      return tell(code === 409 ? '没记上：刚好有别人也在更新。再点一次就好。' : '没记上，可能是连不上 GitHub。过一会儿再点一次。', 'bad')
    }
  }
  return show
}
