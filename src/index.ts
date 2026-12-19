import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-working-directory'
import type {} from '@deepseek-ai/dsh-text-to-speech'
import type {} from '@deepseek-ai/dsh-fs'
import type {} from '@deepseek-ai/dsh-sandbox-policy'
import { generate } from './speech.js'

export const name = 'dsh-native-tts'
export const inject = ['tools', 'workingDirectory', 'textToSpeech', 'fs', 'sandboxPolicy']

export function apply(ctx: Context) {
  ctx.tools.register({
    name: 'generate_speech',
    description: 'Send text to DeepSeek cloud TTS and save a new WAV in the session directory.',
    parameters: {
      type: 'object', additionalProperties: false, required: ['text'],
      properties: {
        text: { type: 'string', minLength: 1 },
        voice: { type: 'string', description: 'Default stella' },
        output: { type: 'string', description: 'WAV filename only' },
      },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
    async execute(args, exec) {
      const agent = exec.agent
      if (!agent) throw new Error('A DSH session is required')
      if (!args || typeof args !== 'object') throw new Error('Invalid arguments')
      const { text, voice, output } = args as Record<string, unknown>
      if (typeof text !== 'string' || (voice !== undefined && typeof voice !== 'string') ||
          (output !== undefined && typeof output !== 'string')) throw new Error('Invalid speech parameters')
      const cwd = await ctx.workingDirectory.ensure(agent, exec.signal)
      const policy = () => ctx.sandboxPolicy.resolve({ session: agent.session })
      return JSON.stringify(await generate(ctx, cwd, { text, voice, output }, exec.signal, policy))
    },
  })
}
