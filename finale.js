// 本届元旦结算。复用主榜过滤、同分名次、高手门槛和北京时间凌晨局的定义。
;(() => {
  const dialog = $('finale'), link = $('finalLink'), hash = '#2027'
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const icons = [
    'M6 4l7 2 19 21-5 5L6 12zM22 34l12-12m-5 8 7 7m-3 1 5-5M25 13l7-7 7-2-2 8-8 8M16 22l-6 6 5 5 6-6M8 24l12 11M12 31l-7 7m-2-5 6 6',
    'M9 38V6m0 1q8-5 16-1t12 0v18q-6 4-14 0T9 25M5 38h10M23 10l2 4 4 2-4 2-2 4-2-4-4-2 4-2z',
    'M24 4A17 17 0 1 0 39 25 15 15 0 0 1 24 4ZM33 4l1.6 5.4L40 11l-5.4 1.6L33 18l-1.6-5.4L26 11l5.4-1.6zM14 23v4l4 2',
    'M7 22a15 15 0 1 0 30 0 15 15 0 1 0-30 0M22 1v12m0 18v12M1 22h12m18 0h12M22 15l5 7-5 7-5-7z'
  ]
  function emblem(path) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
    svg.setAttribute('viewBox','0 0 44 44'); svg.setAttribute('aria-hidden','true')
    const line = document.createElementNS(svg.namespaceURI,'path')
    line.setAttribute('d',path); line.setAttribute('fill','none'); line.setAttribute('stroke','currentColor')
    line.setAttribute('stroke-width','2'); line.setAttribute('stroke-linejoin','round')
    svg.append(line)
    return svg
  }
  const kills = s => s.log.every(p => p.k != null) ? total('k')(s) : null
  function winners(all, value) {
    const eligible = all.filter(s => value(s) != null)
    const best = Math.max(...eligible.map(value))
    return eligible.filter(s => value(s) === best)
  }
  function jump(id) {
    const target = $(id)
    target.focus({preventScroll:true})
    dialog.scrollTo({top:target.offsetTop,behavior:reduced.matches?'instant':'smooth'})
  }
  function picker(label) {
    const pick = names({ariaLabel:label, onchange() {
      if (this.value) localStorage.hexMe = this.value
      else localStorage.removeItem('hexMe')
      draw()
      if (state.me) jump('personal')
      else { $('claim').querySelector('select').focus({preventScroll:true}); $('backTop').click() }
    }})
    pick.options[0].textContent = state.me ? '取消认领' : '选择你的游戏 ID'
    pick.value = state.me ? localStorage.hexMe : ''
    return el('label', {className:'claimPick'}, label, el('i', {ariaHidden:'true'}), pick)
  }
  function mySeason() {
    const me = state.me, s = state.of.get(me)
    $('claim').replaceChildren(me
      ? el('button', {type:'button', onclick:() => jump('personal')}, '我的赛季 ↓')
      : picker('认领自己'))
    $('personal').hidden = !me
    if (!me) { $('mySeason').replaceChildren(); $('switchPlayer').replaceChildren(); return }
    $('switchPlayer').replaceChildren(picker('换人'))
    const expanded = $('mySeason').dataset.id === me && $('mySeason').querySelector('details')?.open
    $('mySeason').dataset.id = me
    const info = el('div', {className:'myName'}, face(s?.hero,me), el('b', {textContent:short(me)}))
    const box = $('mySeason')
    box.replaceChildren(info)
    if (!s) { box.append(el('p', {textContent:'本届还没有有效对局。'})); return }
    const rank = s.no <= 10 ? `总榜第 ${s.no} 名 · ` : ''
    box.append(el('p', {textContent:`${rank}${s.pts} 分 · ${s.n} 局 · 胜率 ${pct(s.rate)}`}))

    // 直接沿用网站各榜的门槛、低分优先规则和并列名次。相同名次优先并列少、上榜人数多的项。
    const boards = playerBoards(me)
    for (const [title,desc,f,show] of [
      ['高手榜','剔除仅拿承伤第一的对局后，按场均分排名', proAvg, v => two(v) + ' 分'],
      ['击杀王','全部有效局累计击杀', kills, times]
    ]) {
      if (f === kills && state.plays.some(p => p.k == null)) continue
      const list = leaders([title,desc,f,show]), x = list.find(y => y.s === s)
      if (x) boards.push({title,desc,list,x,id:title})
    }
    const podium = boards.filter(b => b.x.no <= 3)
    const metricName = b => b.low ? b.desc.split('最低')[0] + '，从低到高排' : b.desc.replace(/最[高多长](?=，|$)/,'').replace('，建议体检','')
    for (const b of podium) b.ties = b.list.filter(y => y.no === b.x.no).length
    podium.sort((a,b) => a.x.no-b.x.no || a.ties-b.ties || b.list.length-a.list.length)
    const place = b => (b.ties>1 ? '并列' : '') + '第 ' + b.x.no + ' 名'
    const feature = (title,value,rank,note,detail) =>
      el('div', {className:'feat'}, el('div', {className:'featRank',textContent:rank}),
        el('b',{textContent:title}), el('strong',{textContent:value}),
        el('div',{textContent:note}), detail ? el('small',{textContent:detail}) : null)
    // 赛季纪录包括同值的其他选手。普通个人纪录仅在榜单不足三项时补位。
    const records = []
    for (const [title,k,show,metric] of RECORDS) {
      const best = s.log.filter(p => p[k] > 0).sort((a,b) => b[k]-a[k])[0]
      if (!best) continue
      const entries = state.plays.filter(p => p[k] != null)
      const no = entries.filter(p => p[k] > best[k]).length + 1
      const top = no === 1, tie = entries.some(p => p[k] === best[k] && (top ? p.w !== me : p !== best))
      const when = [heroName(best.hero), fmt(best.g.t,DAY) + ' ' + fmt(best.g.t,CLOCK)].filter(Boolean).join(' · ')
      records.push({top, no, item:feature(top ? title : metric.split('，')[0], show(best[k]),
        top ? (tie?'并列赛季纪录':'赛季纪录') : '个人纪录',
        top ? metric : when, top ? when : no <= 10 ? `全赛季 ${num(entries.length)} 人次中${tie?'并列':''}第 ${num(no)}` : '')})
    }
    records.sort((a,b) => a.no-b.no)
    const cards = records.filter(r => r.top).map(r => r.item)
    // 同一分区的榜容易讲同一件事，先从不同分区各挑一个。
    const distinct = podium.filter((b,i) => podium.findIndex(x => x.id === b.id) === i)
    const choices = [...distinct, ...podium.filter(b => !distinct.includes(b))]
    const selected = choices.slice(0,Math.max(0,3-cards.length))
    for (const b of selected) {
      const other = b.list.find(x => x.no !== b.x.no)
      cards.push(feature(b.title, b.x.text, place(b) + ' / ' + b.list.length + ' 人上榜', metricName(b),
        b.ties > 1 ? b.ties + ' 人并列' : other ? (b.x.no === 1 ? '第二名' : '第一名') + ' ' + short(other.s.w) + ' · ' + other.text : '仅你上榜'))
    }
    cards.push(...records.filter(r => !r.top).slice(0, Math.max(0,3-cards.length)).map(r => r.item))
    box.append(el('div', {className:'feats'}, ...cards))
    const rest = podium.filter(b => !selected.includes(b))
    if (rest.length) box.append(el('details', {className:'also',open:!!expanded},
      el('summary', {textContent:`还有 ${rest.length} 个榜进了前三`}),
      ...rest.map(b => el('div', {}, el('span', {}, el('b',{textContent:b.title}), el('small',{textContent:metricName(b)})),
        el('strong',{textContent:b.x.text}), place(b)))))
  }
  function render(preview) {
    const { all, rows, need, plays } = state
    const waiting = board.list.filter(p => !state.of.has(p.who))
    const incomplete = plays.some(p => p.k == null)
    const names = group => group.map(s => short(s.w)).join('、')
    const first = all.filter(s => s.no === 1)
    const champion = $('champion')
    champion.replaceChildren()
    if (first.length) {
      const tied = first.length > 1
      champion.append(el('div', {className:'winner'}, preview ? '当前领跑' : '恭喜',
        el('strong', {textContent:names(first)}), preview ? '' : tied ? '并列夺冠！' : '夺冠！'),
        el('p', {textContent:first[0].pts + ' 积分' + (tied ? ' · 并列第一' : ' · ' + first[0].n + ' 场 · 场均 ' + two(first[0].avg) + ' 分')}))
    } else champion.append(el('p', {textContent:'暂无有效对局'}))
    const awards = [
      ['高手榜第一', proAvg, n => '场均 ' + two(n) + ' 分'],
      ['场次第一', s => s.n, n => n + ' 场'],
      ['阎王榜第一', count(night), n => '凌晨 ' + n + ' 场'],
      ['击杀王', kills, n => num(n) + ' 次击杀']
    ]
    $('honours').replaceChildren(...awards.map(([label, value, show], i) => {
      const group = i === 3 && incomplete ? [] : winners(all,value)
      const valid = group.length && (i < 2 || value(group[0]) > 0)
      return el('div', {className:'honour'}, emblem(icons[i]),
        el('div', {className:'award', textContent:label}),
        el('b', {textContent:valid ? names(group) : incomplete && i === 3 ? '待补数据' : '暂无'}),
        el('small', {textContent:valid ? (group.length > 1 ? '并列 · ' : '') + show(value(group[0])) : '—'}))
    }))
    const line = (w,cells) => el('tr', {className:(cells[0] <= 3 ? 'podium' : '') + (w === state.me ? ' claimed' : '')}, ...cells.map(textContent => el('td',{textContent})))
    $('finalRows').replaceChildren(...all.map(s => line(s.w,[s.no,short(s.w),s.pts,s.n,two(s.avg),proAvg(s) == null ? '—' : two(proAvg(s)),
      count(night)(s), kills(s) ?? '—', count(p => p.pts === 5)(s),pct(s.rate)])),
      ...waiting.map(p => line(p.who,['—',short(p.who),0,0,'—','—',0,0,0,'—'])))
    mySeason()
    $('seasonStats').textContent = board.list.length + ' 名选手 · ' + rows.length + ' 场有效对局 · ' + num(all.reduce((sum,s) => sum+s.pts,0)) + ' 总积分'
    $('period').textContent = '北京时间 2026.12.22 18:00 至 2027.01.01 00:00'
    $('finalRules').textContent = '按开局时间统计。高手分剔除仅获承伤第一的对局后取场均，至少 ' + need + ' 场。阎王榜统计凌晨 0 点至 6 点前开局的场次。击杀王按累计击杀评定。'
      + (waiting.length ? ' 未出场选手不排名。' : '') + ' 数据更新于 ' + fmt(board.updated,DAY) + ' ' + fmt(board.updated,CLOCK) + '，截止前开局的补录战绩仍计入。'
    $('finalStatus').textContent = preview ? '预览 · 元旦零点结算' : '赛季结算 · ' + rows.length + ' 场'
    $('listLink').firstChild.data = '全员成绩一览 · ' + board.list.length + ' 人 '
  }

  let timer, released = false, lastState, wasPreview
  function sync() {
    clearTimeout(timer)
    if (!state || board.from !== cupStart) {
      link.hidden = true
      if (dialog.open) dialog.close()
      return
    }
    const delay = midnight - Date.now(), preview = delay > 0
    const start = !preview && !released
    link.hidden = preview
    if (preview) timer = setTimeout(sync, Math.min(delay, 2147483647))
    if (start) released = true
    // 从战报、个人页和发布窗口进入时保留原目的地。普通榜单在跨年时自动展示。
    if (start && (!location.hash || location.hash === '#ladder' || [...$('nav').querySelectorAll('a')].some(a => a.hash === location.hash)) && !$('card').open && !fromWG) {
      history.replaceState(null,'',hash)
    }
    if (location.hash === hash) {
      const opening = !dialog.open
      if (opening || state !== lastState || preview !== wasPreview) render(preview)
      lastState = state; wasPreview = preview
      if (opening) {
        dialog.showModal(); dialog.scrollTop = 0
        resumeReading()
      }
      if (opening || start) illuminate()
    } else if (dialog.open) dialog.close()
    // 先展示已载入的成绩，不让网络请求推迟跨年。跨年后再核对一次最新发布。
    if (start && asked < midnight) refresh().catch(() => {})
  }
  // 有人跨年还在打，结束后发布的战绩也要进入已打开的结算页。
  setInterval(() => {
    if (dialog.open && !document.hidden && Date.now() - asked >= 55000) refresh().catch(() => {})
  }, 60000)
  $('leaveFinal').onclick = () => dialog.close()
  dialog.onclose = () => {
    if (location.hash === hash) history.replaceState(null,'',location.pathname + location.search)
    cancelAnimationFrame(frame)
    resumeReading()
  }
  $('listLink').onclick = () => jump('results')
  $('backTop').onclick = () => dialog.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})
  addEventListener('boardready',sync)
  addEventListener('hashchange',sync)
  addEventListener('pageshow',sync)
  document.addEventListener('visibilitychange',() => { if (!document.hidden) sync() })

  // 背景保留烟花定格。点击放烟花时只重绘透明画布，减弱动态效果时不播放动画。
  let frame
  const sky = $('sky'), ctx = sky.getContext('2d')
  function illuminate() {
    if (!dialog.open || !ctx) return
    cancelAnimationFrame(frame)
    const w=sky.clientWidth, h=sky.clientHeight, scale=Math.min(devicePixelRatio,2)
    sky.width=w*scale; sky.height=h*scale; ctx.scale(scale,scale)
    const gold='#ffcf78', ice='#69eaff', pink='#ff9873'
    const stars = Array.from({length:Math.round(w*h/1550)},()=>[Math.random()*w,Math.random()*h,Math.random()**5*1.5+.3,Math.random()*.68+.18])
    const small=w<700, r=Math.min(w*.166,h*.26)
    const bursts = [[.144,.245,1,gold],[.846,.22,.86,ice],[.08,.48,.42,ice],[.928,.47,.61,gold],[.277,.137,.36,pink],[.7,.115,.31,gold]]
      .map(([x,y,size,color],i)=>({x:x*w,y:y*h,r:r*size,color,delay:(i%3)*180,
        rays:Array.from({length:Math.floor(124*size)+32},(_,j)=> {
          const a=j*2.39996, v=.38+Math.random()*.68
          return [Math.cos(a)*v,Math.sin(a)*v,Math.random()*.65+.28]
        })}))
    const dot=(x,y,r,c,a) => {
      ctx.globalAlpha=a; ctx.fillStyle=c; ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fill()
    }
    function paint(ms) {
      ctx.clearRect(0,0,w,h)
      ctx.globalCompositeOperation='lighter'
      for (const [x,y,r,a] of stars) dot(x,y,r,gold,a*(Math.abs(x/w-.5)<.25?.36:1))
      for (const b of bursts) {
        const t=Math.min(1,Math.max(0,(ms-b.delay)/1750))
        if (!t) continue
        const spread=1-(1-t)**3
        const light=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,b.r)
        light.addColorStop(0,b.color+'55');light.addColorStop(.35,b.color+'13');light.addColorStop(1,b.color+'00')
        ctx.globalAlpha=1;ctx.fillStyle=light;ctx.fillRect(b.x-b.r,b.y-b.r,b.r*2,b.r*2)
        for (const [dx,dy,a] of b.rays) {
          for (let j=0;j<13;j++) {
            const pos=spread*(1-j*.056), x=b.x+dx*b.r*pos, y=b.y+b.r*(dy*pos+.23*pos**3)
            dot(x,y,(j? .64:1.3)*(small?.65:1),b.color,a*(1-j/14))
          }
        }
        dot(b.x,b.y,1.8,'#fffbe0',.9)
      }
      ctx.globalAlpha=1
    }
    if (reduced.matches) return paint(2300)
    const start=performance.now()
    function animate(now) {
      paint(now-start+110)
      if (now-start<2100) frame=requestAnimationFrame(animate)
    }
    frame=requestAnimationFrame(animate)
  }
  $('salute').onclick=illuminate
  new ResizeObserver(() => { if (dialog.open) illuminate() }).observe(sky)
  sync()
})()
