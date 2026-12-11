import { useQuery } from '@tanstack/react-query';
import * as apiFns from './conversations.api';

export const useConversations = (filters: apiFns.ListFilters) =>
  useQuery({ queryKey: ['conversations', filters], queryFn: () => apiFns.listConversations(filters), placeholderData: (p) => p });

export const useConversation = (id: string | undefined) =>
  useQuery({ queryKey: ['conversation', id], enabled: !!id, queryFn: () => apiFns.getConversation(id!), staleTime: 30_000 });

export const useStats = () => useQuery({ queryKey: ['stats'], queryFn: apiFns.getStats });
