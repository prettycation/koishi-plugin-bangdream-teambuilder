'use strict'
const { Schema, h } = require('koishi')
const { integer, binding, pt, post, liveModes, usage, validate, UsageError } = require('./team')

exports.name = 'bangdream-teambuilder'
exports.inject = ['database']
exports.Config = Schema.object({
  backendUrl: Schema.string().required().description('可信 Tsugu 后端根地址'),
  calcBackendUrl: Schema.string().description('可选的组队 API 根地址，覆盖上项'),
  token: Schema.string().role('secret').description('可选的组队后端令牌'),
  compress: Schema.boolean().default(true),
  useEasyBG: Schema.boolean().default(true),
})

function render(item) {
  if (typeof item?.string !== 'string') throw new Error('无法解析组队回复。')
  if (item.type === 'string') return h.text(item.string)
  if (item.type !== 'base64') throw new Error('未知组队回复类型。')
  const bytes = Buffer.from(item.string, 'base64')
  const mime = bytes[0] === 137 ? 'image/png' : bytes[0] === 82 ? 'image/webp' : 'image/jpeg'
  return h.image(bytes, mime)
}

exports.apply = (ctx, config) => {
  const pending = new Set()
  const detail = '/teamBuildDetail'
  const team = '/calcResult/team'
  const root = ctx.command('组队计算 [eventId:posint]', '查看配置，可指定活动')
  function register(command, path, build = () => ({})) {
    return command.userFields(['tsugu']).action(async ({ session, options }, ...args) => {
      let key
      try {
        validate(command, options, args)
        const player = binding(session.user.tsugu)
        const fields = build(options, ...args)
        const id = player.mainServer + '/' + player.playerId
        if (pending.has(id)) return '该玩家已有组队请求，请等完成后再试。'
        key = id
        pending.add(key)
        const body = { ...player, compress: config.compress, useEasyBG: config.useEasyBG, ...fields }
        if (path === '/searchComposition') delete body.playerId
        return (await post(config, path, body)).map(render)
      } catch (error) {
        return h.text(error instanceof UsageError ? error.message + '\n' + usage(command) : error.message)
      } finally {
        if (key) pending.delete(key)
      }
    })
  }
  const sub = (name, description) => root.subcommand(name, description)
  function withOptions(command, definitions) {
    for (const [name, syntax, hint] of definitions)
      command.option(name, syntax + ' ' + hint, { hint })
    return command
  }
  register(root, detail, (_, eventId) => ({ eventId }))
  register(sub('查组队 [eventId:posint] [id:posint]', '查看推荐队伍'), '/searchComposition',
    (_, eventId, id) => ({ eventId, id }))
  for (const [name, action, description] of [
    ['导入配置', 'importPlayerData', '导入绑定玩家的主乐队'],
    ['重置歌曲', 'resetSong', '恢复默认曲目'],
    ['一键升级', 'levelUp', '模拟满级加成'],
    ['重置等级', 'levelReset', '清零模拟加成'],
  ]) register(sub(name, description), detail + '/' + action)

  register(sub('选择歌曲 <slot:string> <songId:posint> <diff:string>', '位置 1/2/3/all，难度 ez/nm/hd/ex/sp'),
    detail + '/updateSong', (_, slot, songId, diff) => {
      const difficulty = ['ez', 'nm', 'hd', 'ex', 'sp'].indexOf(diff.toLowerCase())
      if (difficulty < 0) throw new Error('难度可选 ez/nm/hd/ex/sp')
      const target = slot === 'all' ? { id: -1 } : { slot: integer(Number(slot), 1, 3, '位置') - 1 }
      return { ...target, songId, difficulty }
    })
  register(withOptions(sub('添加卡牌 <text:text>', '向模拟卡组添加卡牌'), [
    ['skill', '-s <skill:integer>', '技能等级'],
    ['rank', '-r <rank:integer>', '突破等级'],
  ]), detail + '/addCard',
    (o, text) => ({ text, skill_level: integer(o.skill ?? 1, 1, 5, '技能等级'), break_rank: integer(o.rank ?? 0, 0, 4, '突破等级') }))
  register(sub('删除卡牌 <text:text>', '从模拟卡组移除卡牌'), detail + '/delCard', (_, text) => ({ text }))
  register(sub('开始计算 [eventId:posint]', '计算最高分队伍'), team,
    (_, eventId) => ({ eventId, mode: 'maximize' }))
  register(sub('微操计算 [eventId:posint]', '优化队伍击打时机'), team,
    (_, eventId) => ({ eventId, mode: 'maximize', hitTiming: true }))
  register(withOptions(sub('PT计算 [eventId:posint]', '计算活动 PT 队伍'), [
    ['band', '-b <band:integer>', '任务 LIVE 需填实际支援乐队综合力'],
    ['live', '-l <live:string>', '演出模式（单人 solo，协力 cooperative），按活动可选 ' + liveModes.join('、')],
    ['stat', '-z <stat:integer>', '协力队友综合力（四人统一）'],
    ['skill', '-s <skill:integer>', '协力队长加分百分比'],
    ['duration', '-t <duration:number>', '协力技能秒数'],
  ]), team,
    (options, eventId) => ({ eventId, ...pt(options) }))
}
