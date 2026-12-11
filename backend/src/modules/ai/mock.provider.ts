import { AiProvider } from './provider';

export class MockAiProvider implements AiProvider {
  async suggestReply(): Promise<string> {
    return 'Thanks for reaching out, and sorry for the trouble. Could you share your order number so I can look into this for you?';
  }
}
