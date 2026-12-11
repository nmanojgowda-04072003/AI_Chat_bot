import type { Server } from 'socket.io';
import type { ConversationDto } from '../modules/conversations/conversations.repo';
import type { MessageDto } from '../modules/messages/messages.repo';

let io: Server | null = null;
export const setIo = (s: Server) => { io = s; };
export const room = (id: string) => `conversation:${id}`;

export function broadcastMessage(message: MessageDto, conversation?: ConversationDto) {
  io?.to(room(message.conversationId)).emit('message:new', { message });
  if (conversation) broadcastConversation(conversation);
}
export function broadcastConversation(conversation: ConversationDto) {
  io?.to('agents').to(room(conversation.id)).emit('conversation:updated', { conversation });
}
export function broadcastCreated(conversation: ConversationDto) {
  io?.to('agents').emit('conversation:created', { conversation });
}
