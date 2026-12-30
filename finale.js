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
      state.me = board.list.find(p=>short(p.id)===this.value)?.who
      boardPending = true
      render(Date.now()<midnight)
      if (state.me) jump('personal')
      else { $('claim').querySelector('select').focus({preventScroll:true}); $('backTop').click() }
    }})
    pick.options[0].textContent = state.me ? '取消认领' : '选择你的游戏 ID'
    pick.value = state.me ? localStorage.hexMe : ''
    return el('label', {className:'claimPick'}, label, el('i', {ariaHidden:'true'}), pick)
  }
  // 让本人的单局纪录、五杀和双第一各算一项。同样多时看积分、伤害，最后取较新一局。
  function standout(s) {
    const stats = [['dmg','伤害'],['taken','承伤'],['k','击杀'],['a','助攻']].map(([key,label]) => {
      const values = s.log.map(p => p[key]).filter(v => v != null)
      return {key,label,peak:Math.max(...values),avg:values.reduce((a,b) => a+b,0)/(values.length || 1)}
    })
    const [{p,peaks}] = s.log.map(p => {
      const peaks = stats.filter(x => x.peak > x.avg && p[x.key] === x.peak)
      return {p,peaks,hits:peaks.length + Number(p.pts === 5) + Number(p.penta > 0)}
    }).sort((a,b) => b.hits-a.hits || b.p.pts-a.p.pts || b.p.dmg-a.p.dmg)
    const why = []
    if (p.pts === 5) {
      const n = count(q => q.pts === 5)(s)
      why.push(`你在这局拿了伤害、承伤双第一。${s.n} 局里，你${n===1?'仅这一次拿满了 5 分':'共 '+n+' 次拿满 5 分'}。`)
    }
    if (p.penta) why.push(total('penta')(s)===1?'你本届唯一一次五杀，就在这局。':`你本届拿了 ${total('penta')(s)} 次五杀，其中 ${p.penta} 次就在这局。`)
    if (peaks.length) {
      const best = peaks.sort((a,b) => b.peak/b.avg-a.peak/a.avg)[0]
      why.push(peaks.map(x => num(x.peak)+(['k','a'].includes(x.key)?' 次':' 点')+x.label).join('、') + (peaks.length>1?'，都':'，') + '创下了你本届的单局纪录。')
      if (best.peak/best.avg >= 1.1) why.push(`这局的${best.label}是你场均的 ${two(best.peak/best.avg)} 倍。`)
    }
    if (!why.length) {
      const taken = p.taken / Math.max(1,p.five.reduce((n,q)=>n+q.taken,0))
      why.push(s.n===1?'这是你本届唯一一局。':'这是你本届得分最高的对局之一。')
      why.push(`你打出了全队 ${pct(p.part)} 的伤害，扛下了全队 ${pct(taken)} 的伤害。`)
    }
    const {g} = p
    const hero = heroName(p.hero) || (p.hero ? '英雄 #'+p.hero : '英雄未记录')
    const data = [g.win?'胜利':'失败',g.sec?mins(g.sec/60):'',p.k!=null&&p.d!=null&&p.a!=null?`${p.k} / ${p.d} / ${p.a}`:'',p.pts+' 分']
    return el('div',{className:'chapter standout'}, picture(p.hero,'centerImg'),
      el('div',{className:'moment'},el('div',{className:'momentDate'},'最特别的一局　',fmt(g.t,DAY),' ',fmt(g.t,CLOCK)),
        el('b',{textContent:hero}),el('div',{className:'scoreline',textContent:data.filter(Boolean).join('  ·  ')}),
        el('p',{textContent:why.join('')}),seasonPeaks(s)))
  }

  function seasonPeaks(s) {
    const day = bestDay(s), date = dayOf(day.p.g.t)
    const dates = s.log.filter(p => dayOf(p.g.t) === date)
    const points = new Map()
    for (const p of s.log) if (p.hero) points.set(p.hero,(points.get(p.hero) ?? 0)+p.pts)
    const best = [...s.heroes].sort((a,b) => points.get(b.hero)-points.get(a.hero))[0]
    const tag = (title,name,text) => el('div', {}, el('span',{textContent:title}),el('b',{textContent:name}),el('p',{textContent:text}))
    const dayInfo = s.pts ? `${day.n} 局拿下 ${day.pts} 分，贡献了本届 ${pct(day.pts/s.pts)} 的积分。` : `共 ${day.n} 局，赢了 ${dates.filter(p=>p.g.win).length} 局。`
    const heroPoints = best && points.get(best.hero)
    return el('div',{className:'myPeaks'},
      tag(s.pts?'单日最高分':'最近出场',dayName(date),dayInfo),
      best ? tag(heroPoints?'拿分最多的英雄':'出场最多的英雄',heroName(best.hero)||'英雄 #'+best.hero,
        `${best.n} 局 ${best.win} 胜，拿到 ${heroPoints} 分，场均 ${two(heroPoints/best.n)} 分。`) : null)
  }

  // S16 全球总决赛共 98 局，含入围赛。OE 的 WLDs 还收了 9 月的 12 局 LPL 冒泡赛，必须按正式赛期排除。
  const benchmarks = [
    ['伤害','Viper','dmg',532522,19],
    ['击杀','Knight','k',87,19],
    ['助攻','ON','a',209,19],
    ['承伤','Xun','taken',535427,19],
    ['时长','BLG','sec',40972,19]
  ]
  const sumStat = (s,k) => {
    const v = s.log.map(p => k==='sec' ? p.g.sec : p[k])
    return v.every(n => Number.isFinite(n) && (k!=='sec'||n>0)) ? v.reduce((a,b)=>a+b,0) : null
  }
  const percent = n => dec(100*n)+'%'
  const clockTime = sec => sec < 3600 ? mins(sec/60) : Math.floor(sec/3600)+'时'+Math.floor(sec%3600/60)+'分'+(sec%60 ? sec%60+'秒' : '')
  let mode = 'auto'
  function comparison(s) {
    const panel = el('div',{className:'worlds'})
    const photo = who => el('img',{src:'year/'+who.toLowerCase()+'.png',alt:who,loading:'lazy',decoding:'async'})
    const measures = benchmarks.map(([label,who,key,base,n]) => {
      const totals = state.all.map(x => sumStat(x,key)).filter(v => v != null)
      const average = totals.filter(v => v < base/2).length > totals.length/2
      return {label,who,key,base,n,average,value:sumStat(s,key)}
    })
    const k = sumStat(s,'k'), a = sumStat(s,'a'), d = sumStat(s,'d'), gold = sumStat(s,'gold'), dmg = sumStat(s,'dmg')
    const team = s.log.flatMap(p => p.five)
    const teamKills = team.every(p => p.k!=null) ? team.reduce((n,p)=>n+p.k,0) : null
    const multiple = (value,ref) => {
      const ratio = value/ref
      return el('strong',{textContent:ratio>0 && ratio<.005 ? '不到 0.01 倍' : two(ratio)+' 倍'})
    }
    const detail = (label,who,value,ref,show) => el('div',{className:'proRow extraStat'},
      el('b',{textContent:label}),value==null?(label==='KDA' && d===0?'你本届零阵亡，不计算倍数。':'数据不足'):el('span',{},'你 '+show(value)+'　'+who+' '+show(ref)+'　',multiple(value,ref)))
    const secondary = [
      [detail('伤害转化率','Viper',gold&&dmg!=null?dmg/gold:null,532522/328945,percent)],
      [detail('KDA','Knight',k!=null&&a!=null&&d>0?(k+a)/d:null,(87+151)/26,two),
       detail('参团率','Knight',teamKills&&a!=null?(k+a)/teamKills:null,(87+151)/306,percent)]
    ]
    const actions = [['下路','打出','点伤害'],['中路','拿下','次击杀'],['辅助','送出','次助攻'],['打野','扛下','点伤害']]
    const lines = measures.map(() => el('div',{className:'proRow mainStat'}))
    const players = actions.map(([role],i) => {
      const {who,key} = measures[i]
      const extras = secondary[i] || []
      if (i>=2) {
        const [p] = winners(s.log,x=>x[key])
        if (p && p[key]>0) extras.push(el('div',{className:'peakNote'},
          fmt(p.g.t,DAY),'，你用',heroName(p.hero)||'当局英雄','单局',actions[i][1],'了 ',num(p[key]),' ',actions[i][2],'。'))
      }
      return el('div',{className:'proPlayer'},
        el('div',{className:'portrait'},photo(who),el('div',{className:'proName'},el('b',{textContent:who}),role)),
        lines[i],el('div',{className:'proExtras'},...extras))
    })
    function update() {
      for (const button of panel.querySelectorAll('.proTabs button')) button.ariaPressed = String(button.value===mode)
      measures.forEach(({who,key,value,base,n,average,label},i) => {
        const avg = mode==='avg' || (mode==='auto' && average)
        const line = lines[i], mine = value/(avg?s.n:1), ref = base/(avg?n:1)
        line.setAttribute('aria-label',(avg?'场均':'累计')+label)
        if (value==null) { line.textContent='本届'+label+'记录不全，暂时无法比较。'; return }
        if (key==='sec') {
          line.replaceChildren(el('p',{},'BLG 在世界赛',avg?'平均每局打了 ':'打了 19 局，共用 ',el('b',{textContent:clockTime(ref)}),'。'),
            el('p',{},'你在海斗',avg?'平均每局打了 ':'打了 '+s.n+' 局，共用 ',el('b',{textContent:clockTime(mine)}),'。'),
            el('div',{className:'proRatio'},avg?'你的场均时长是 BLG 的 ':'相当于 BLG 世界赛总时长的 ',multiple(mine,ref)))
          return
        }
        const [,verb,unit] = actions[i]
        const format = avg && (key==='k'||key==='a') ? two : num
        line.replaceChildren(el('p',{},who,' 在世界赛',avg?'场均':'累计',verb,' ',format(ref),' ',unit,'。'),
          el('p',{},'你在海斗',avg?'场均':'累计',verb,' ',el('b',{textContent:format(mine)}),' ',unit,'，'),
          el('div',{className:'proRatio'},'相当于 '+who+' 的 ',multiple(mine,ref)))
      })
    }
    const pages = ['你和 S16 的 BLG','承伤、英雄池与助攻','一起走到最后'].map((title,i) => {
      const tabs = el('div',{className:'proTabs'})
      for (const [value,textContent] of [['auto','自动'],['avg','场均'],['sum','累计']]) {
        tabs.append(el('button',{type:'button',value,textContent,onclick:()=>{mode=value;update()}}))
      }
      const page = el('div',{className:'proCompare'},
        el('div',{className:'edition',textContent:'0'+(i+1)+' / 03　·　你的 '+s.n+' 局海斗　·　BLG 的 19 局世界赛'}),
        el('div',{className:'proTitle'},el('b',{textContent:title}),tabs))
      if (i===0) page.append(el('div',{className:'proPair'},players[0],players[1]))
      else if (i===1) {
        const count = s.heroes.length
        const complete = s.log.every(p=>p.hero)
        const bin = el('div',{className:'proPlayer binPool'},
          el('div',{className:'portrait'},photo('Bin'),el('div',{className:'proName'},el('b',{textContent:'Bin'}),'上路')),
          el('div',{className:'binStat'},el('p',{},'世界冠军上单 Bin，在本届全球总决赛中掏出了 ',el('b',{textContent:'8'}),' 个不同的英雄。'),
            complete ? el('p',{},'而你，短短十天里就掏出了 ',el('b',{textContent:String(count)}),' 个英雄，是他的') : '本届英雄记录不全，暂时无法比较。',
            complete ? el('div',{className:'proRatio'},multiple(count,8)) : null))
        page.append(el('div',{className:'trio'},players[3],bin,players[2]))
      }
      else page.append(el('div',{className:'lineup'},...['Bin','Xun','Knight','Viper','ON'].map(photo)),
        lines[4],el('div',{className:'newWish'},'希望新的一年，',el('br'),'你也能和 ',el('b',{textContent:'S16 的 BLG'}),' 一样圆满。'))
      panel.append(el('div',{className:'chapter proScene'},page))
      return page
    })
    for (const [i,textContent] of ['Xun、Bin 与 ON','和 BLG 一起走到最后'].entries()) {
      pages[i].parentElement.append(el('button',{className:'nextPage',type:'button',textContent,
        onclick:()=>pages[i+1].parentElement.scrollIntoView({behavior:reduced.matches?'instant':'smooth'})}))
    }
    update()
    const link = (textContent,href) => el('a',{textContent,href,target:'_blank',rel:'noopener noreferrer'})
    const sources = el('details',{className:'proNotes',open:!!$('mySeason').querySelector('.proNotes[open]')},
      el('summary',{textContent:'怎么算的？查看数据来源'}),
      el('p',{},'自动模式逐项判断。若超过半数有完整数据的选手未达到对应基准总量的 50%，双方就都按场均比。KDA、参团率和伤害转化率始终按总量计算。'),
      el('p',{},link('2026 全球总决赛赛程','https://leaguerecords.com/championships/worlds/2026'),' · ',
        link('Oracle’s Elixir 逐局数据','https://github.com/iiSTORM/New/blob/9498fc91677060c6733cfa9c7264c2c7dbc379d9/oracles_elixir/2026.csv.gz'),
        '。仅统计 BLG 在 S16 全球总决赛的 19 局，累计 11 小时 22 分 52 秒，场均约 35 分 56 秒。'),
      el('p',{},'除英雄池外，各项取 BLG 队内最高值。Viper 打出 532,522 点伤害，伤害转化率 161.9%。Knight 拿下 87 次击杀，KDA 为 9.15，参团率 77.8%。ON 送出 209 次助攻。Xun 累计承伤 535,427，按每局的每分钟承伤和时长还原。'),
      el('p',{},'参团率按击杀加助攻除以全队击杀，伤害转化率按对英雄伤害除以总金币。海斗与职业赛模式不同，倍数仅比较统计量。单杀和一血缺少记录，未作比较。'))
    sources.append(el('p',{},'选手照片来自 ',link('LoL Esports · Bilibili Gaming','https://lolesports.com/en-GB/teams/bilibili-gaming'),'。'))
    sources.append(el('p',{},'英雄池按本届使用过的不同英雄数统计，重复出场只算一次。',link('Bin 的 19 局世界赛','https://gol.gg/players/player-stats/2606/season-ALL/split-Summer/tournament-Worlds%202026%20Main%20Event/champion-ALL/'),'共使用 8 个英雄。'))
    sources.append(el('p',{},'最胡的三局取自 ',link('海斗榜 26.24','https://haidoubang.com/augments'),'。单枚或同英雄双枚组合至少 500 局，胜率高出英雄总体至少 8 个百分点就算胡。每人每局只取最高差值，未达标再比完整四枚的平均差值。全场至少 3 人胡了就是神仙局，先比人数，再比达标者各自最高胜率差值之和。缺失的对手不作推断。选取率是该英雄有效海克斯对局中最终选到它的比例，受刷新机会影响，不参与排名。选取率不超过 2%、胜率至少 55% 且高出英雄至少 5 个百分点，标为冷门绝配。'),
      el('p',{},'最疯狂的一天、最晚结束的一局按北京时间中午 12 点换日。场次相同取积分更高的一天。单日最高分沿用榜单早上 6 点换日。'))
    pages.at(-1).append(sources)
    return panel
  }
  // 选手的对局按开局时间倒序排列。封面只讲本届的第一局。
  function cover(me,s) {
    const name = short(me)
    const width = Array.from(name).reduce((n,c) => n + (c.charCodeAt(0)<128 ? .68 : 1),0)
    const story = el('div',{className:'story'},
      el('div',{className:'edition',textContent:'知顺妹k博士杯　·　海斗赛报'}),
      el('div',{className:'myName',role:'heading',ariaLevel:'2',style:{'--letters':Math.max(6,width)}},
        el('b',{textContent:name}),'在 ',el('span',{textContent:'2026'}),' 的最后'))
    const panel = el('div',{className:'chapter yearCover'},story)
    if (!s) {
      story.append(el('p',{textContent:'个人成就 0 项 · 本届还没有有效对局。'}))
      return panel
    }
    const first = s.log.at(-1), hero = heroName(first.hero)
    const stat = (n,unit) => el('span',{},el('b',{textContent:String(n)}),' '+unit)
    story.append(el('p',{},fmt(first.g.t,DAY),' ',fmt(first.g.t,CLOCK),'，',hero ? '你用'+hero+'打了本届第一局。' : '你打了本届第一局。'),
      s.no <= 10 ? el('div',{className:'myRank',textContent:'总榜第 '+s.no+' 名'}) : '',
      el('div',{className:'myStats'},stat(s.pts,'分'),stat(s.n,'局'),stat(pct(s.rate),'胜率')))
    return panel
  }
  function partners(s) {
    const pairs = state.pairs.filter(x => x.who.includes(s.w))
    const own = x => x.own[x.who.indexOf(s.w)]
    const games = winners(pairs,x => x.n), points = winners(pairs,own)
    const same = games.length === points.length && games.every(x => points.includes(x))
    const group = (label,top,value) => {
      const names = top.map(x => short(x.who.find(w => w!==s.w)))
      return el('div',{className:'partner'},el('div',{},label,' · ',top.length>1?'各 ':'',
        el('strong',{textContent:value})),el('b',{},...names.map((name,i) =>
          el('span',{textContent:name+(i<names.length-1?'、':'')}))))
    }
    const score = own(points[0])+' 分'
    return el('div',{className:'chapter partners'},el('div',{className:'story'},
      el('div',{className:'edition',textContent:'一起海斗的人'}),
      group('和你同队最多',games,games[0].n+' 局'),
      !s.pts ? el('div',{textContent:'这届你还没拿分。'}) : same
        ? el('div',{className:'partner'},'同队时你拿分也最多 · ',points.length>1?'各 ':'',el('strong',{textContent:score}))
        : group('同队时你拿分最多',points,score),
      el('p',{textContent:(s.pts ? points : games).length>1?'新的一年，挑一个人双排一次吧。':'新的一年和他双排一次吧。'})))
  }
  const noonDay = t => Math.floor((t - 4*3600000)/86400000)
  function busiest(s) {
    const days = new Map()
    for (const p of s.log) {
      const date = noonDay(p.g.t)
      if (!days.has(date)) days.set(date,{date,games:[],pts:0})
      const day = days.get(date)
      day.games.push(p)
      day.pts += p.pts
    }
    const {date,games,pts} = [...days.values()].sort((a,b)=>b.games.length-a.games.length || b.pts-a.pts)[0]
    games.reverse()
    const first = games[0].g, last = games.at(-1).g
    const wins = games.filter(p=>p.g.win).length
    const stamp = t => fmt(t,DAY)+' '+fmt(t,CLOCK)
    const seconds = games.every(p=>p.g.sec>0) && games.reduce((n,p)=>n+p.g.sec,0)
    return el('div',{className:'chapter busiest'},el('div',{className:'story'},
      el('div',{className:'edition',textContent:'最疯狂的一天'}),
      el('div',{className:'busyDate'},fmt(date*86400000+4*3600000,DAY)),
      el('p',{},'这一天，你打了 ',el('b',{textContent:games.length+' 局'}),'，拿下了 ',el('b',{textContent:pts+' 分'}),'。'),
      seconds ? el('p',{},'光是在游戏里，就待了 ',el('b',{textContent:clockTime(seconds)}),'。') : null,
      el('div',{className:'busyStrip'},...games.map((p,i)=>el('i',{style:{'--i':i},className:p.g.win?'won':'lost',title:stamp(p.g.t)+' '+heroName(p.hero)+' · '+p.pts+' 分'}))),
      el('div',{className:'busyScore'},el('span',{textContent:wins+' 胜'}),el('span',{textContent:(games.length-wins)+' 负'})),
      el('small',{},stamp(first.t),' 开局',last.sec?'　至　'+stamp(last.t+last.sec*1000)+' 结束':'')))
  }
  function latest(s) {
    // 够蹲单独从北京时间中午（UTC 04:00）起算，早上 8 点开的局仍算前一晚。跨午的局按开局归属。
    const end = g => g.t + g.sec*1000
    const timed = s.log.filter(p => p.g.sec > 0)
    const [last] = winners(timed,p => end(p.g)-noonDay(p.g.t)*86400000)
    const story = el('div',{className:'story'},el('div',{className:'edition',textContent:'最晚结束的一局'}))
    if (last) {
      const {g,hero} = last, clock = {...CLOCK,second:'2-digit'}
      story.append(el('div',{className:'lateTime',textContent:fmt(end(g),clock)}),
        el('b',{textContent:'够蹲'}),
        el('p',{},fmt(end(g),DAY),'，你打到这个点才结束。'),
        el('p',{className:'lateMatch'},'第 ',s.n-s.log.indexOf(last),' 局　',heroName(hero),' · ',g.win?'胜利':'失败',' · ',last.pts,' 分'),
        el('small',{},fmt(g.t,DAY),' ',fmt(g.t,clock),' 开局 · ',mins(g.sec/60)),
        el('small',{},timed.length<s.n?'只计有时长的 '+timed.length+' 局':''))
    } else story.append(el('p',{textContent:'暂无对局时长，无法计算结束时间。'}))
    return el('div',{className:'chapter late'},story)
  }
  // 海斗榜 26.24 快照 20261227T000542Z-f72d0ba8，hero-cohorts/{id}/all.json。
  // summary.winRate 和三档强化的 winRate 均换成万分数。3170–3176 是五杀乐队附加标记。
  let luckData, nearby
  function roll(p,data,rarePicks) {
    const [base,rates,pairs] = data[p.hero] || []
    if (!rates) return
    const ids = [...new Set(p.augs)].filter(id=>id && (id<3170 || id>3176))
    const known = ids.filter(id=>rates[id]).sort((a,b)=>a-b)
    if (!known.length) return
    let peak = -1, star, pair
    for (const [i,id] of known.entries()) {
      const [wr,,pick] = rates[id]
      if (pick<=200 && wr>=5500 && wr-base>=500) rarePicks?.push({p,id,wr,pick})
      if (wr>=peak) { peak=wr; star=id; pair=null }
      for (const other of known.slice(i+1)) {
        const combo = pairs?.[id+'-'+other]
        if (combo && combo[0]>peak) {
          peak=combo[0]; star=id; pair={other,wr:peak,n:combo[1]}
        }
      }
    }
    if (peak-base<800) {
      if (ids.length!==4 || known.length!==4) return
      star=pair=null
    }
    const mean = known.reduce((n,id)=>n+rates[id][0],0)/known.length-base
    return {p,base,rates,ids,star,pair,lift:star?peak-base:0,mean}
  }
  function pager(panel,deck,hint='') {
    let current = 0
    const go = i => deck.scrollTo({left:i*deck.clientWidth,behavior:reduced.matches?'instant':'smooth'})
    const arrow = (label,text,step) => el('button',{type:'button',ariaLabel:label,textContent:text,onclick:()=>go(current+step)})
    const prev = arrow('上一页','‹',-1), next = arrow('下一页','›',1)
    const count = el('span',{ariaLive:'polite'})
    const sync = () => {
      current = Math.round(deck.scrollLeft/deck.clientWidth)
      count.textContent = (current+1)+' / '+deck.children.length
      prev.disabled = current===0
      next.disabled = current===deck.children.length-1
      if (hint) {
        next.classList.toggle('swipeHint',current===0)
        next.textContent = current===0 ? hint : '›'
      }
    }
    panel.append(el('div',{className:'luckPager'},prev,count,next))
    deck.onscroll = sync
    deck.onkeydown = e=>{
      if (e.key==='ArrowLeft'||e.key==='ArrowRight') {
        e.preventDefault()
        go(current+(e.key==='ArrowLeft'?-1:1))
      }
    }
    sync()
  }
  function showDivine(matches,box) {
    const deck = el('div',{className:'luckDeck',tabIndex:0,ariaLabel:'个人高光，左右翻看神仙局'},box.querySelector('.standout'))
    const name = id=>called.augs[id]||'#'+id
    for (const {p:me,hits,full} of matches) {
      const g = me.g
      const side = ours=>{
        const team = hits.filter(x=>!!x.p.g===ours).sort((a,b)=>b.lift-a.lift)
        return el('div',{className:'duelSide'},
          el('h3',{},ours?'我方':'对方',' · ',team.length,' 人'),
          ...team.map(({p,base,star,pair,lift})=>{
            const rest = p.augs.filter(id=>id && id!==star && id!==pair?.other)
            return el('div',{className:'duelist'},
              el('div',{className:'fighter'},face(p.hero),el('div',{},el('b',{},heroName(p.hero),p===me?' · 你':''),el('small',{},two(base/100),'% → ',two((base+lift)/100),'%'))),
              el('strong',{},'+',two(lift/100),' 个百分点'),
              el('div',{className:'synergy'},name(star),pair?' ＋ '+name(pair.other):''),
              el('div',{className:'otherKeys'},rest.map(name).join(' · ')))
          }),team.length?null:el('div',{className:'otherKeys'},full?'无人达标':'暂无记录'))
      }
      deck.append(el('div',{className:'chapter duel'},el('div',{className:'duelBoard'},
        el('div',{className:'edition'},fmt(g.t,DAY),' ',fmt(g.t,CLOCK),'　',heroName(me.hero),' · ',g.win?'胜利':'失败'),
        el('div',{className:'duelTitle'},'神仙局　',full?'':'至少',hits.length,' 人胡了'),
        el('div',{className:'duelTeams'},side(true),el('i',{},'VS'),side(false)))))
    }
    box.prepend(deck)
    pager(box,deck,'左滑看神仙局')
  }
  function luckiest(s) {
    const note = el('small',{textContent:'正在核对海斗榜数据…'})
    const panel = el('div',{className:'luckPanel'},note)
    nearby = new IntersectionObserver(entries=>{
      if (!entries.some(e=>e.isIntersecting)) return
      nearby.disconnect()
      load()
    },{root:dialog,rootMargin:'110% 0px'})
    nearby.observe(panel)
    return panel
    function load() {
      luckData ??= fetch('year/lucky.json?v=4').then(r=>r.json())
      luckData.then(data=>{
        if (!panel.isConnected) return
        const choices = [], rarePicks = []
        const matches = []
        for (const p of s.log) {
          const choice = roll(p,data,rarePicks)
          if (choice) choices.push(choice)
          const {g} = p
          const foes = g.foes || data.foes?.[g.id+':'+g.team] || []
          const players = [...p.five,...foes.map(([hero,augs])=>({hero,augs}))]
          const hits = players.map(q=>roll(q,data)).filter(x=>x?.lift)
          const lifts = hits.map(x=>x.lift)
          const n = lifts.length, total = lifts.reduce((sum,x)=>sum+x,0)
          if (n>=3) matches.push({p,n,total,hits,full:players.length===10})
        }
        if (matches.length) showDivine(matches.sort((a,b)=>b.n-a.n || b.total-a.total),panel.previousElementSibling)
        const top = choices.sort((a,b)=>b.lift-a.lift || b.mean-a.mean).slice(0,3)
        if (!top.length) { note.textContent='暂时没有可比的对局。'; return }
        const rate = v => (v/100).toFixed(2)+'%'
        rarePicks.sort((a,b)=>a.pick-b.pick)
        const deck = el('div',{className:'luckDeck',tabIndex:0,ariaLabel:'最胡的对局，左右滑动切换'})
        for (const [index,{p,base,rates,ids,star,pair,mean}] of top.entries()) {
          const name = id=>called.augs[id]||'#'+id
          const rare = rarePicks.find(x=>x.p===p) || (index===top.length-1 && rarePicks.find(x=>!top.some(y=>y.p===x.p)))
          const story = el('div',{className:'story'},
            el('div',{className:'edition',textContent:['最胡的一把','第二胡的一把','第三胡的一把'][index]}),
            el('div',{className:'luckHero',textContent:heroName(p.hero)||'英雄 #'+p.hero}),
            el('div',{className:'scoreline'},fmt(p.g.t,DAY),' ',fmt(p.g.t,CLOCK),'　',p.g.win?'胜利':'失败',' · ',p.pts,' 分'),
            el('div',{className:'rolls'},...ids.map((id,i)=>{
              const [wr,n,pick] = rates[id] || []
              return el('div',{className:id===star || id===pair?.other?'jackpot':'',style:{'--i':i}},
                called.augs[id]?gearFace('augs',name(id)):null,el('b',{textContent:name(id)}),
                el('strong',{textContent:n?'胜率 '+rate(wr):'—'}),el('small',{textContent:n?'选取 '+rate(pick):'样本不足'}))
            })),
            pair ? el('p',{},'「',name(star),'」遇上「',name(pair.other),'」，',heroName(p.hero),'在 ',num(pair.n),' 局中的组合胜率达 ',el('b',{textContent:rate(pair.wr)}),'，比平时高 ',two((pair.wr-base)/100),' 个百分点。')
              : star ? el('p',{},'「',name(star),'」一到手，',heroName(p.hero),'就胡了！这枚海克斯的胜率比英雄平时高出 ',el('b',{textContent:two((rates[star][0]-base)/100)}),' 个百分点。')
              : el('p',{},'这四枚海克斯搭配',heroName(p.hero),'，单枚胜率平均比英雄平时',mean>=0?'高 ':'低 ',el('b',{textContent:two(Math.abs(mean)/100)}),' 个百分点。'),
            rare ? el('p',{className:'rarePick'},rare.p===p?'冷门绝配 · ':'另有一把冷门绝配 · '+fmt(rare.p.g.t,DAY)+' ',
              heroName(rare.p.hero)+'的「'+name(rare.id)+'」选取率只有 '+rate(rare.pick)+'，胜率却有 '+rate(rare.wr)+'。') : null)
          const slide = el('div',{className:'chapter luck'},picture(p.hero,'centerImg'),story)
          deck.append(slide)
          entrance.observe(slide)
        }
        note.replaceWith(deck)
        if (top.length===1) return
        pager(panel,deck)
      }).catch(()=>{luckData=null;note.textContent='胜率数据加载失败，请稍后再试。'})
    }
  }
  const entrance = new IntersectionObserver(entries=>{
    for (const e of entries) e.target.classList.toggle('lit',e.isIntersecting)
  },{root:dialog,rootMargin:'-8% 0px'})
  const chapters = $('chapters')
  $('showAwards').onclick = () => $('backTop').click()
  function markChapter() {
    if (!dialog.open || $('personal').hidden) return
    const pages = [...$('mySeason').children]
    const current = pages.findIndex(p => p.getBoundingClientRect().bottom > dialog.clientHeight*.45)
    const active = chapters.querySelector('[aria-current]')
    if (active === chapters.children[current]) return
    active?.removeAttribute('aria-current')
    chapters.children[current]?.setAttribute('aria-current','step')
  }
  dialog.addEventListener('scroll',markChapter)
  function contents() {
    const pages = [...$('mySeason').children]
    const titles = ['序章','疯狂','高光','最胡','队友','够蹲','成就','BLG']
    chapters.replaceChildren(...pages.map((page,i) => {
      const go = target => target.scrollIntoView({behavior:reduced.matches?'instant':'smooth',block:'start'})
      const next = pages[i+1]
      const footer = page.querySelector('.proScene:last-child') || page
      footer.append(el('button',{type:'button',className:'nextPage',textContent:next ? ['最疯狂的一天','最特别的一局','最胡的一把','一起海斗的人','最晚结束的一局','个人成就','你和 BLG'][i] : '特别鸣谢',
        onclick:() => next ? go(next) : jump('thanks')}))
      return el('button',{type:'button',textContent:titles[i],onclick:() => go(page)})
    }))
    for (const section of dialog.querySelectorAll('.chapter')) entrance.observe(section)
    markChapter()
  }
  function mySeason() {
    nearby?.disconnect()
    entrance.disconnect()
    const me = state.me, s = state.of.get(me)
    $('claim').replaceChildren(me
      ? el('button', {type:'button', onclick:() => jump('personal')}, '我的赛季 ↓')
      : picker('认领自己'))
    $('personal').hidden = !me
    if (!me) { chapters.replaceChildren(); $('mySeason').replaceChildren(); $('switchPlayer').replaceChildren(); return }
    $('switchPlayer').replaceChildren(picker('换人'))
    const expanded = $('mySeason').dataset.id === me && $('feats')?.classList.contains('expanded')
    $('mySeason').dataset.id = me
    const report = $('mySeason')
    const versus = s && comparison(s)
    report.replaceChildren(cover(me,s))
    if (!s) { contents(); return }
    const box = el('div',{className:'gallery'})
    report.append(busiest(s),el('section',{className:'luckPanel divineBook',ariaLabel:'个人高光'},standout(s)),luckiest(s),partners(s),latest(s),el('div',{className:'chapter medals'},box),versus)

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
    const metricName = b => b.title==='肝帝' ? '有效对局总场次' : b.low ? b.desc.split('最低')[0] + '，从低到高排' : b.desc.replace(/最[高多长](?=，|$)/,'').replace('，建议体检','')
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
    const distinct = podium.filter((b,i) => podium.findIndex(x => x.id === b.id) === i).slice(0,Math.max(0,3-cards.length))
    const choices = [...distinct, ...podium.filter(b => !distinct.includes(b))]
    for (const b of choices) {
      const other = b.list.find(x => x.no !== b.x.no)
      cards.push(feature(b.title, b.x.text, place(b) + ' / ' + b.list.length + ' 人上榜', metricName(b),
        b.ties > 1 ? b.ties + ' 人并列' : other ? (b.x.no === 1 ? '第二名' : '第一名') + ' ' + short(other.s.w) + ' · ' + other.text : '仅你上榜'))
    }
    // 补位的个人纪录不计入成就。折叠按实际列数保留两行，展开后仍由同一个网格排版。
    const count = cards.length
    box.append(el('div',{className:'featTitle',id:'featTitle'},'个人成就 ',el('strong',{textContent:String(count)}),' 项'))
    if (count) {
      const grid = el('div',{className:'feats',id:'feats'}, ...cards)
      box.append(grid)
      if (count > 2) {
        const toggle = el('button',{className:'featToggle',type:'button'})
        toggle.setAttribute('aria-controls','feats')
        function showAll(open) {
          grid.classList.toggle('expanded',open)
          toggle.setAttribute('aria-expanded',String(open))
          toggle.textContent = open ? '收起成就 ↑' : '成就多到要刷屏啦！要展开吗'
        }
        showAll(!!expanded)
        toggle.onclick = () => {
          const close = grid.classList.contains('expanded')
          showAll(!close)
          $('featTitle').scrollIntoView({block:'start',behavior:'instant'})
        }
        box.append(toggle)
      }
    }
    if (count < 3) {
      const extra = records.filter(r => !r.top).slice(0,3-count)
      if (extra.length) box.append(el('div',{className:'bestTitle',textContent:'个人纪录 · '+extra.length+' 项'}),
        el('div',{className:'feats'}, ...extra.map(r => r.item)))
    }
    contents()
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
      champion.append(el('div', {className:'winner'}, tied ? '并列冠军' : '冠军',
        el('strong', {textContent:names(first)})),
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
        $('reportLoading')?.remove()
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
  const track = $('cupTrack'), music = $('cupMusic')
  track.volume = .36
  function musicState() {
    music.setAttribute('aria-pressed',String(!track.paused))
    music.setAttribute('aria-label',(track.paused?'播放':'暂停')+'背景音乐《零点之后》')
    music.firstElementChild.textContent = track.paused?'♫':'Ⅱ'
  }
  track.onplay = track.onpause = musicState
  music.onclick = async () => {
    if (!track.paused) return track.pause()
    if (track.error) track.load()
    music.lastChild.data = ' 音乐'
    try { await track.play() } catch (e) {
      if (e.name !== 'AbortError') music.lastChild.data = ' 重试'
    }
  }
  window.addEventListener('pagehide',()=>track.pause())
  dialog.onclose = () => {
    track.pause()
    if (boardPending) draw(true)
    if (location.hash === hash) history.replaceState(null,'',location.pathname + location.search)
    cancelAnimationFrame(frame)
    resumeReading()
  }
  $('afterThanks').onclick = () => jump('results')
  $('listLink').onclick = () => jump('results')
  $('backTop').onclick = () => dialog.scrollTo({top:0,behavior:reduced.matches?'instant':'smooth'})
  addEventListener('boardready',sync)
  addEventListener('hashchange',sync)
  addEventListener('pageshow',sync)
  document.addEventListener('visibilitychange',() => { if (!document.hidden) sync() })

  // 只在结算封面可见时循环，减少动态效果时保留静态烟花。
  let frame
  const sky = $('sky'), ctx = sky.getContext('2d')
  function illuminate() {
    cancelAnimationFrame(frame)
    frame=requestAnimationFrame(startFireworks)
  }
  function startFireworks() {
    if (!dialog.open || !ctx || document.hidden || dialog.scrollTop>=sky.clientHeight) return
    const w=sky.clientWidth, h=sky.clientHeight, scale=Math.min(devicePixelRatio,1.5)
    sky.width=w*scale; sky.height=h*scale; ctx.scale(scale,scale)
    const gold='#ffcf78', ice='#69eaff', pink='#ff9873'
    const layer = $('stars'), field = layer.getContext('2d')
    layer.width=sky.width; layer.height=sky.height; field.scale(scale,scale)
    const stars = Array.from({length:Math.round(w*h/1550)},()=>[Math.random()*w,Math.random()*h,Math.random()**5*1.5+.3,Math.random()*.68+.18])
    field.fillStyle=gold
    for (const [x,y,r,a] of stars) {
      field.globalAlpha=a*(Math.abs(x/w-.5)<.25?.36:1)
      field.beginPath(); field.arc(x,y,r,0,Math.PI*2); field.fill()
    }
    const small=w<700, r=Math.min(w*.166,h*.26)
    const bursts = [[.144,.245,1,gold],[.846,.22,.86,ice],[.08,.48,.42,ice],[.928,.47,.61,gold],[.277,.137,.36,pink],[.7,.115,.31,gold]]
      .map(([x,y,size,color],i)=>({x:x*w,y:y*h,r:r*size,color,delay:i*390-950,period:2400+Math.random()*750,
        rays:Array.from({length:Math.floor(86*size)+26},(_,j)=> {
          const a=j*2.39996, v=.38+Math.random()*.68
          return [Math.cos(a)*v,Math.sin(a)*v,Math.random()*.65+.28]
        })}))
    let extra = []
    const start=performance.now()
    $('salute').onclick=()=>{
      if (reduced.matches) return illuminate()
      extra=bursts.map((b,i)=>({...b,x:b.x+(Math.random()-.5)*r*.6,y:b.y+h*.065,delay:performance.now()-start+i*110,period:Infinity}))
    }
    function paint(ms) {
      ctx.clearRect(0,0,w,h)
      ctx.globalCompositeOperation='lighter'
      for (const b of bursts.concat(extra)) {
        if (ms>=b.delay+b.period) {
          b.delay=ms
          b.y=h*(.11+Math.random()*.39)
          b.color=[gold,ice,pink][Math.floor(Math.random()*3)]
        }
        const t=reduced.matches?.65:(ms-b.delay)/2050
        if (t<=0 || t>=1) continue
        const glow=reduced.matches?1:Math.min(1,t*10,(1-t)*1.8)
        const spread=1-(1-t)**3
        const light=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,b.r)
        light.addColorStop(0,b.color+'55');light.addColorStop(.35,b.color+'13');light.addColorStop(1,b.color+'00')
        ctx.globalAlpha=glow;ctx.fillStyle=light;ctx.fillRect(b.x-b.r,b.y-b.r,b.r*2,b.r*2)
        ctx.strokeStyle=b.color
        if (t<.45) {
          ctx.globalAlpha=.48*(1-t/.45)
          ctx.beginPath(); ctx.arc(b.x,b.y,b.r*spread*.78,0,Math.PI*2); ctx.stroke()
        }
        ctx.fillStyle=b.color
        for (const [dx,dy,a] of b.rays) {
          for (let j=0;j<7;j++) {
            const pos=spread*(1-j*.099), x=b.x+dx*b.r*pos, y=b.y+b.r*(dy*pos+.23*pos**3)
            const size=(j?1.35:2.8)*(small?.72:1)
            ctx.globalAlpha=glow*a*(1-j/7)
            ctx.fillRect(x-size/2,y-size/2,size,size)
          }
        }
        ctx.fillStyle='#ffefbd'; ctx.globalAlpha=glow
        const flash=2+b.r*.13*Math.max(0,1-t*5)
        ctx.fillRect(b.x-flash,b.y-.7,flash*2,1.4)
        ctx.fillRect(b.x-.7,b.y-flash,1.4,flash*2)
      }
      ctx.globalAlpha=1
    }
    if (reduced.matches) return paint(2300)
    let last=-Infinity
    function animate(now) {
      if (!dialog.open || document.hidden) return
      if (now-last>=32) { paint(now-start); last=now }
      frame=requestAnimationFrame(animate)
    }
    frame=requestAnimationFrame(animate)
  }
  new IntersectionObserver(([entry])=>{
    $('sky').parentElement.classList.toggle('inView',entry.isIntersecting)
    if (entry.isIntersecting) illuminate()
    else cancelAnimationFrame(frame)
  },{root:dialog}).observe(sky)
  document.addEventListener('visibilitychange',illuminate)
  reduced.addEventListener('change',illuminate)
  new ResizeObserver(() => { if (dialog.open) illuminate() }).observe(sky)
  sync()
})()
