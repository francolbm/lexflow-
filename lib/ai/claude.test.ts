import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { generateWithClaude, generateWithClaudeDetailed, MAX_OUTPUT_TOKENS, TRUNCATION_NOTICE } from './claude'

// `usage` padrão do mock = objeto da API Anthropic, com os 4 campos que o painel de consumo lê.
const USAGE = { input_tokens: 120, output_tokens: 80, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
const MODEL_RESP = 'claude-sonnet-5-20261101'

const reply = (over: Record<string, unknown>) =>
  vi.fn(async () => new Response(JSON.stringify({
    content: [{ type: 'text', text: 'minuta' }], usage: USAGE, model: MODEL_RESP, ...over,
  }), { status: 200 }))

describe('generateWithClaudeDetailed', () => {
  beforeEach(() => { process.env.ANTHROPIC_API_KEY = 'k'; delete process.env.AI_MOCK })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('pede 16000 tokens de saída à API, com raciocínio adaptativo explícito', async () => {
    const f = reply({ stop_reason: 'end_turn' }); vi.stubGlobal('fetch', f)
    vi.spyOn(console, 'info').mockImplementation(() => {})
    await generateWithClaudeDetailed('sys', 'user')
    const body = JSON.parse((f.mock.calls[0] as unknown as [string, { body: string }])[1].body)
    expect(body.max_tokens).toBe(16000); expect(MAX_OUTPUT_TOKENS).toBe(16000)
    expect(body.thinking).toEqual({ type: 'adaptive' })
  })
  it('stop_reason max_tokens -> truncated true, com usage e model propagados', async () => {
    vi.stubGlobal('fetch', reply({ stop_reason: 'max_tokens' })); vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(await generateWithClaudeDetailed('s', 'u')).toEqual({ text: 'minuta', truncated: true, usage: USAGE, model: MODEL_RESP })
  })
  it('stop_reason end_turn -> truncated false, com usage e model propagados', async () => {
    vi.stubGlobal('fetch', reply({ stop_reason: 'end_turn' }))
    vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(await generateWithClaudeDetailed('s', 'u')).toEqual({ text: 'minuta', truncated: false, usage: USAGE, model: MODEL_RESP })
  })
  it('usage ausente/parcial é normalizado para zeros (Task #25: painel nunca lê undefined)', async () => {
    const f = vi.fn(async () => new Response(JSON.stringify({
      content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', usage: { input_tokens: 10 },
    }), { status: 200 }))
    vi.stubGlobal('fetch', f)
    vi.spyOn(console, 'info').mockImplementation(() => {})
    const r = await generateWithClaudeDetailed('s', 'u')
    expect(r.usage).toEqual({ input_tokens: 10, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 })
    expect(r.model).toBe('claude-sonnet-5') // fallback quando a resposta não trouxe `model`
  })
  it('generateWithClaude devolve só o texto, sem aviso (read-process legado migrado, mas a função continua)', async () => {
    vi.stubGlobal('fetch', reply({ stop_reason: 'max_tokens' }))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'info').mockImplementation(() => {})
    expect(await generateWithClaude('s', 'u')).toBe('minuta')
  })
  it('modo simulado nunca é truncado, não chama a API e devolve usage zerado', async () => {
    process.env.AI_MOCK = '1'; const f = vi.fn(); vi.stubGlobal('fetch', f)
    const r = await generateWithClaudeDetailed('s', 'Tipo de documento: peticao')
    expect(r.truncated).toBe(false); expect(f).not.toHaveBeenCalled()
    expect(r.usage).toEqual({ input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 })
    expect(r.model).toBe('claude-sonnet-5')
  })
  it('aviso de truncamento tem o texto combinado', () => {
    expect(TRUNCATION_NOTICE).toContain('[⚠️ TEXTO TRUNCADO'); expect(TRUNCATION_NOTICE).toContain('solicitar continuação')
  })
})
