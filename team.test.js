const test = require('node:test')
const assert = require('node:assert/strict')
const { binding, pt, post, usage, validate, UsageError } = require('./team')

test('help and validation follow the registered command, including new options', () => {
  const command = {
    displayName: '示例', declaration: ' [id]', _arguments: [{ name: 'id' }],
    _options: { mode: { syntax: '-m, --mode <mode>', hint: '模式' } },
  }
  assert.throws(() => validate(command, { 1: 'solo' }, []), /未知选项 -1/)
  assert.throws(() => validate(command, { support: 123 }, []), /未知选项 --support/)
  assert.throws(() => validate(command, {}, [12, '支援123']), /多余参数 支援123/)
  assert.equal(usage(command), '示例 [id]\n-m, --mode <mode> 模式')
  command._options.extra = { syntax: '--extra', hint: '附加项' }
  validate(command, { extra: true }, [12])
  assert.match(usage(command), /--extra 附加项/)
  command._arguments[0].variadic = true
  validate(command, {}, [12, 13])
})

test('PT validation keeps the cause and leaves syntax to Koishi', async t => {
  t.mock.method(global, 'fetch', async () =>
    Response.json({ message: '缺少参数。另一客户端的用法。' }, { status: 400 }))
  await assert.rejects(post({ backendUrl: 'http://example.invalid' }, '/calcResult/team', pt({})),
    error => error instanceof UsageError && error.message === '缺少参数')
})

test('uses selected player without updating observed server preferences', () => {
  const user = Object.freeze({
    mainServer: '3', userPlayerIndex: 1, displayedServerList: Object.freeze(['3', 'NaN']),
    userPlayerList: [{ server: 3, playerId: 1 }, { server: '3', playerId: '2' }],
  })
  assert.deepEqual(binding(user), { mainServer: 3, playerId: 2 })
  assert.deepEqual(binding({ ...user, userPlayerIndex: 4 }), { mainServer: 3, playerId: 1 })
  assert.throws(() => binding({ ...user, mainServer: 0 }))
  assert.throws(() => binding({}))
})

test('mission support is explicit and zero is valid', () => {
  assert.deepEqual(pt({ live: 'solo', band: 0 }), { mode: 'pt-maximize', request: { liveVariant: 'solo' }, supportBand: 0 })
  assert.equal('supportBand' in pt({}), false)
  for (const band of [-1, NaN, 1.2, 10000001]) assert.throws(() => pt({ band }))
})

test('cooperative parameters require a complete set', () => {
  assert.throws(() => pt({ live: 'cooperative' }))
  const data = pt({ live: 'cooperative', stat: 350000, skill: 150, duration: 7 })
  assert.equal(data.request.cooperative.teammates.leaderScoreUp, 1.5)
})

test('accepts both response shapes and reports backend errors', async t => {
  const items = [{ type: 'string', string: 'ok' }]
  const config = { backendUrl: 'http://example.invalid/', token: 'test' }
  const mock = t.mock.method(global, 'fetch', async () => Response.json(items))
  assert.deepEqual(await post(config, '/teamBuildDetail', {}), items)
  assert.equal(mock.mock.calls[0].arguments[1].headers.authorization, 'Bearer test')
  mock.mock.mockImplementation(async () => Response.json({ data: { items } }))
  assert.deepEqual(await post(config, '/calcResult/team', {}), items)
  mock.mock.mockImplementation(async () => Response.json({ message: '需要支援综合力' }, { status: 400 }))
  await assert.rejects(post(config, '/calcResult/team', {}), /需要支援综合力/)
})
