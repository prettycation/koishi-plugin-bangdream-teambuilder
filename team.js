'use strict'

function integer(value, min, max, label) {
  if (!Number.isSafeInteger(value) || value < min || value > max)
    throw new Error(label + '应为 ' + min + ' 至 ' + max + ' 的整数')
  return value
}

// Read only the binding. Koishi tracks nested writes on observed objects.
function binding(user) {
  const list = user?.userPlayerList
  if (!Array.isArray(list) || !list.length) throw new Error('请先在 Tsugu 绑定玩家并启用本地数据库。')
  const server = String(user.mainServer)
  const match = player => player && String(player.server) === server
  const selected = list[user.userPlayerIndex]
  const player = match(selected) ? selected : list.find(match)
  if (!player || !/^[0-4]$/.test(server) || !/^[1-9]\d*$/.test(String(player.playerId)))
    throw new Error('主服务器没有有效绑定，请检查玩家状态列表。')
  return { mainServer: Number(server), playerId: integer(Number(player.playerId), 1, Number.MAX_SAFE_INTEGER, '玩家 ID') }
}

function pt(options) {
  const { band, live, stat, skill, duration } = options
  const request = {}
  if (live) {
    if (!['solo', 'cooperative', 'versus', 'festival', 'medley', 'challenge_cp'].includes(live))
      throw new Error('未知演出模式，请查看帮助。')
    request.liveVariant = live
  }
  if (live === 'cooperative' || [stat, skill, duration].some(x => x != null)) {
    if (live !== 'cooperative' || !Number.isFinite(duration) || duration <= 0 || duration > 10)
      throw new Error('协力请同时指定 -l cooperative -z 综合力 -s 加分百分比 -t 技能秒数')
    request.cooperative = { teammates: {
      expectedStat: integer(stat, 0, 1000000, '队友综合力'),
      leaderScoreUp: integer(skill, 0, 300, '加分百分比') / 100,
      leaderSkillDuration: duration,
    } }
  }
  const data = { mode: 'pt-maximize', request }
  if (band != null) data.supportBand = integer(band, 0, 10000000, '支援综合力')
  return data
}

async function post(config, path, body) {
  const base = config.calcBackendUrl || config.backendUrl
  const headers = { 'content-type': 'application/json' }
  if (config.token) headers.authorization = 'Bearer ' + config.token
  let response
  try {
    response = await fetch(base.replace(/\/+$/, '') + path, {
      method: 'POST', headers, body: JSON.stringify(body),
      redirect: 'error', signal: AbortSignal.timeout(360000),
    })
  } catch (error) {
    throw new Error(error.name === 'TimeoutError' ? '计算超时，请稍后重试。' : '无法连接组队后端，请检查地址。')
  }
  const result = await response.json().catch(() => null)
  if (!response.ok || result?.status === 'error') {
    if (response.status === 401 || response.status === 403) throw new Error('组队后端拒绝访问，请检查令牌。')
    if (response.status === 404) throw new Error('组队后端缺少接口 ' + path)
    throw new Error(typeof result?.message === 'string' ? result.message.slice(0, 240) : '组队请求失败 HTTP ' + response.status)
  }
  const items = result?.data?.items ?? result
  if (!Array.isArray(items) || !items.length) throw new Error('未收到组队结果，请检查后端版本。')
  return items
}

module.exports = { integer, binding, pt, post }
