import Anthropic from '@anthropic-ai/sdk';
import { AppError } from '../../utils/AppError';
import { AiProvider } from './provider';

export class AnthropicProvider implements AiProvider {
  private client: Anthropic;
  constructor(apiKey: string, private model: string, private timeoutMs: number) {
    this.client = new Anthropic({ apiKey, maxRetries: 0 });
  }

  async suggestReply({ system, conversation }: { system: string; conversation: string }) {
    try {
      const res = await this.client.messages.create(
        {
          model: this.model,
          max_tokens: 300,
          system,
          messages: [{ role: 'user', content: conversation }],
        },
        { timeout: this.timeoutMs },
      );
      return res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
    } catch (e: any) {
      if (e instanceof Anthropic.APIConnectionTimeoutError) {
        throw new AppError('AI_TIMEOUT', 504, 'The AI took too long. Try again.');
      }
      throw new AppError('AI_UNAVAILABLE', 503, 'AI suggestions are temporarily unavailable. You can continue responding manually.');
    }
  }
}
