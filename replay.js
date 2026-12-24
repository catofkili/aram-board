// 拖进来的回放文件（.rofl）→ 网页要的格式。全在浏览器里读，不联网、不上传，只有用到时才加载这个文件
import { score, toSite } from './hex.js'

// 赛后数据是文件末尾的一段 JSON：{ gameLength, …, statsJson: "[十个人]" }，前面几十 MB 是录像，不用读。
// 各版本的文件头不一样，所以不解析文件头，直接在末尾找这段 JSON
export async function read(file) {
  const tail = await file.slice(-2e6).text(), from = tail.lastIndexOf('{"gameLength"'), to = tail.lastIndexOf('}')
  if (from < 0) throw Error('不是回放文件')
  const meta = JSON.parse(tail.slice(from, to + 1))
  return { sec: Math.round(meta.gameLength / 1000), ps: typeof meta.statsJson === 'string' ? JSON.parse(meta.statsJson) : meta.statsJson }
}

// 文件里没有开打时间，只能估：编号大致按时间递增（116 局里最多倒退 37 分钟），用网页上前后两局推算；再怎么也不会晚于「文件时间减去时长」。
// 文件里也没有 MVP（存成 null）。有 null 的局，下次有人用 WeGame 更新时会自动重查，换成准确的时间和数据（hex.js 的 pending）
const guess = (id, sec, saved, rows) => {
  const all = rows.map(r => [+r.id, r.t]).sort((a, b) => a[0] - b[0]), next = all.findIndex(x => x[0] > id), a = all[next - 1], b = all[next], last = saved - sec * 1000
  return Math.round(a && b ? Math.min(last, a[1] + (b[1] - a[1]) * (id - a[0]) / (b[0] - a[0])) : last)
}

// 返回 { id, row 算分的局 } 或 { id, why 不算的原因 }。hero：英雄英文名（小写）→ 编号
export function convert({ sec, ps }, name, saved, board, hero) {
  const id = name.match(/\d{8,12}/)?.[0]
  if (!id) return { id: name, why: '文件名里没有对局 ID。别改文件名，用客户端下载的原名' }
  if (board.rows.some(r => r.id === id)) return { id, why: '已经在榜上了' }
  if (ps?.length !== 10 || !ps.some(p => +p.PLAYER_AUGMENT_1)) return { id, why: '不是海克斯大乱斗，不算' }
  if (ps.some(p => +p.GAME_ENDED_IN_EARLY_SURRENDER)) return { id, why: '重开局，不算' }
  const t = guess(+id, sec, saved, board.rows), num = (p, k) => +p[k] || 0, some = (p, k, n, i0) => Array.from({ length: n }, (_, i) => num(p, k + (i + i0))).filter(Boolean)
  if (t < board.from || t >= (board.to || Infinity)) return { id, why: '不在比赛时间里，不算' }
  const all = ps.map(p => ({ u: `${p.RIOT_ID_GAME_NAME}#${p.RIOT_ID_TAG_LINE}`, team: +p.TEAM, win: p.WIN === 'Win', dmg: num(p, 'TOTAL_DAMAGE_DEALT_TO_CHAMPIONS'), taken: num(p, 'TOTAL_DAMAGE_TAKEN'),
    // 顺序同 hex.js 的 extra()
    x: [hero.get(String(p.SKIN).toLowerCase()) ?? null, num(p, 'CHAMPIONS_KILLED'), num(p, 'NUM_DEATHS'), num(p, 'ASSISTS'), num(p, 'GOLD_EARNED'), num(p, 'TIME_CCING_OTHERS'), num(p, 'QUADRA_KILLS'), num(p, 'PENTA_KILLS'), null,
      num(p, 'TOTAL_HEAL_ON_TEAMMATES'), num(p, 'TOTAL_TIME_SPENT_DEAD'), num(p, 'TURRETS_KILLED'), some(p, 'ITEM', 6, 0), some(p, 'PLAYER_AUGMENT_', 6, 1)] }))
  const listed = new Map(board.list.map(p => [p.id, p.id])), [row] = toSite(score([{ id, t, sec, ps: all }], listed))
  if (row) return { id, row }
  const out = [100, 200].map(team => all.filter(p => p.team === team && !listed.has(p.u))).sort((a, b) => a.length - b.length)[0]
  return { id, why: `不算分，队里这些人不在名单上：${out.map(p => p.u).join('、')}` }
}
