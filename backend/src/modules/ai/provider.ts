export interface AiProvider {
  suggestReply(input: { system: string; conversation: string }): Promise<string>;
}
