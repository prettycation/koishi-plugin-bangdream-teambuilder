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

const liveModes = ['solo', 'cooperative', 'versus', 'festival', 'medley', 'challenge_cp']

function usage(command) {
  return [command.displayName + command.declaration,
    ...Object.values(command._options).filter(o => o.hint).map(o => o.syntax + ' ' + o.hint),
  ].join('\n')
}

class UsageError extends Error {}

function validate(command, options, args) {
  const unknown = Object.keys(options).filter(key => !Object.hasOwn(command._options, key))
  const extra = command._arguments.at(-1)?.variadic ? [] : args.slice(command._arguments.length)
  const issues = []
  if (unknown.length) issues.push('未知选项 ' + unknown.map(k => (k.length === 1 ? '-' : '--') + k).join('、'))
  if (extra.length) issues.push('多余参数 ' + extra.join('、'))
  if (issues.length) throw new UsageError(issues.join('，').slice(0, 120))
}

function pt(options) {
  const { band, live, stat, skill, duration } = options
  const request = {}
  if (live) {
    if (!liveModes.includes(live)) throw new UsageError('未知演出模式。')
    request.liveVariant = live
  }
  if (live === 'cooperative' || [stat, skill, duration].some(x => x != null)) {
    if (live !== 'cooperative' || !Number.isFinite(duration) || duration <= 0 || duration > 10)
      throw new UsageError('协力需选择 cooperative 并填写队友综合力、加分百分比和技能秒数（大于 0 且不超过 10）。')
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
    const message = typeof result?.message === 'string' ? result.message.slice(0, 240) : '组队请求失败 HTTP ' + response.status
    // PT errors can append instructions intended for a different client.
    if (body.mode === 'pt-maximize' && response.status === 400)
      throw new UsageError(message.split(/[。\n]/, 1)[0])
    throw new Error(message)
  }
  const items = result?.data?.items ?? result
  if (!Array.isArray(items) || !items.length) throw new Error('未收到组队结果，请检查后端版本。')
  return items
}

module.exports = { integer, binding, pt, post, liveModes, usage, validate, UsageError }
