import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-working-directory'
import type {} from '@deepseek-ai/dsh-text-to-speech'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { generate } from './speech.js'

export const name = 'dsh-native-tts'
export const inject = ['tools', 'workingDirectory', 'textToSpeech']

export function apply(ctx: Context) {
  ctx.tools.register(defineTool({
    name: 'generate_speech',
    description: 'Send exact text to DSH DeepSeek cloud TTS and save a new WAV in the session directory. Return its absolute path for present. On failure report the error without exploring credentials or source.',
    parameters: {
      text: { type: 'string', required: true, description: 'Plain text to speak verbatim' },
      voice: { type: 'string', description: 'DeepSeek voice ID, default stella' },
      output: { type: 'string', description: 'New WAV filename only, e.g. question.wav' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      if (!exec.agent) throw new Error('A local DSH session is required')
      const cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      return JSON.stringify(await generate(ctx.textToSpeech, cwd, args, exec.signal))
    },
  }))
}
