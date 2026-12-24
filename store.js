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
  return [fresh && `新增 ${fresh} 局`, gone && `删掉 ${gone} 局`, altered.length && `改了 ${altered.length} 局旧数据`, filled && `补全 ${filled} 局的趣味数据`,
    joined && `名单加了 ${joined}`, left && `名单去掉 ${left}`, (a.from !== b.from || a.to !== b.to) && '改了起止时间',
    !joined && !left && JSON.stringify(a.list) !== JSON.stringify(b.list) && '改了称呼或名单顺序'].filter(Boolean).join('，')
}

// ---- 按对局 ID 更新：主页和更新页共用 ----
// 编号放在 WeGame 的网址里带过去（?hex=…），书签看到就只查这几局，不从头查。两个网站不能互相读存储，只有网址递得过去
export const byId = (form, input, out) => {
  const tell = (text, look = '') => { out.hidden = false; out.className = 'tip ' + look; out.textContent = text }
  form.onsubmit = async e => {
    e.preventDefault()
    const all = [...new Set(input.value.match(/\d{8,}/g))].slice(0, 20)
    if (!all.length) return tell('没看到对局 ID。它是一串十来位的数字。', 'bad')
    // 先开窗口再等别的：等完再开，浏览器会当成弹窗拦掉。手机上没有书签，不开
    const phone = matchMedia('(pointer: coarse)').matches, w = phone ? null : window.open('about:blank')
    const had = new Set(await fetch(`/${REPO.split('/')[1]}-data/data.json`, { cache: 'no-cache' }).then(r => r.json()).then(b => b.rows.map(r => r.id), () => []))
    const want = all.filter(id => !had.has(id)), old = all.length - want.length
    if (!want.length) { w?.close(); return tell(old > 1 ? `这 ${old} 局网页上都有了，不用补。` : '这局网页上已经有了，不用补。', 'good') }
    if (phone) return tell(`有 ${want.length} 局网页上还没有。手机上查不了，用电脑打开这个网页再补。`, 'bad')
    if (!w) return tell('浏览器拦住了新窗口。在地址栏右边允许弹出窗口，再点一次。', 'bad')
    w.location = `https://www.wegame.com.cn/helper/lol/v2/index.html?hex=${want.join('.')}`
    tell(`${old ? `有 ${old} 局网页上已经有了，剩下 ${want.length} 局。` : ''}在新开的 WeGame 页面上点一下书签「海克斯记分」，它只查这 ${want.length} 局。算分的话再点「发布到网页」。`)
  }
}
