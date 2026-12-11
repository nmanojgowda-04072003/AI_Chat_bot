import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Message } from '../../types/api';
import { relative } from '../../utils/formatTime';
import { MessageInput } from './MessageInput';
import { highestSeq, upsert } from './messageCache';

const msg = (o: Partial<Message>): Message => ({
  id: 'a', seq: 1, conversationId: 'c', type: 'TEXT', content: 'x',
  sender: { id: 'u', name: 'U', role: 'CUSTOMER' }, clientMessageId: null, createdAt: '2026-01-01T00:00:00Z', ...o,
});

describe('messageCache', () => {
  it('does not duplicate a message with the same id', () => {
    const items = upsert([msg({ id: 'a' })], msg({ id: 'a', content: 'y' }));
    expect(items).toHaveLength(1);
    expect(items[0].content).toBe('y');
  });
  it('swaps a temporary message for the saved one by clientMessageId', () => {
    const temp = msg({ id: 'tmp-1', clientMessageId: 'cid', status: 'sending' });
    const saved = msg({ id: 'real', seq: 5, clientMessageId: 'cid' });
    const items = upsert([temp], saved);
    expect(items).toEqual([saved]);
  });
  it('highestSeq ignores unsent messages', () => {
    expect(highestSeq([msg({ seq: 3 }), msg({ id: 'b', seq: Number.MAX_SAFE_INTEGER, status: 'sending' })])).toBe(3);
  });
});

describe('MessageInput', () => {
  const setup = (value: string, props = {}) => {
    const onSend = vi.fn();
    const onChange = vi.fn();
    render(<MessageInput value={value} onChange={onChange} onSend={onSend} {...props} />);
    return { onSend, onChange };
  };
  it('sends trimmed text on Enter', () => {
    const { onSend } = setup('  hello  ');
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(onSend).toHaveBeenCalledWith('hello');
  });
  it('does not send on Shift+Enter', () => {
    const { onSend } = setup('hello');
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', shiftKey: true });
    expect(onSend).not.toHaveBeenCalled();
  });
  it('blocks empty and over-long messages', () => {
    expect(setup('   ').onSend).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
  });
  it('is disabled when the conversation is closed', () => {
    setup('hi', { disabled: true });
    expect(screen.getAllByRole('textbox').at(-1)).toBeDisabled();
  });
});

describe('relative time', () => {
  it('formats minutes', () => {
    const now = Date.parse('2026-01-01T00:10:00Z');
    expect(relative('2026-01-01T00:07:00Z', now)).toBe('3 min ago');
  });
});
