import { FormEvent, KeyboardEvent } from 'react';
import { Button } from '../../components/ui';

export const MAX_LEN = 2000;

export function MessageInput({ value, onChange, onSend, onTyping, disabled, placeholder = 'Type a message…' }: {
  value: string; onChange: (v: string) => void; onSend: (text: string) => void; onTyping?: () => void;
  disabled?: boolean; placeholder?: string;
}) {
  const trimmed = value.trim();
  const tooLong = value.length > MAX_LEN;
  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    if (disabled || !trimmed || tooLong) return;
    onSend(trimmed);
    onChange('');
  };
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); }
  };
  return (
    <form onSubmit={submit} className="border-t border-slate-200 bg-white p-3">
      <label htmlFor="msg" className="sr-only">Message</label>
      <textarea
        id="msg" rows={2} value={value} disabled={disabled} placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value); onTyping?.(); }} onKeyDown={onKey}
        className="w-full resize-none rounded-md border border-slate-300 p-2 text-sm disabled:bg-slate-100"
      />
      <div className="mt-2 flex items-center justify-between">
        <span className={`text-xs ${tooLong ? 'text-red-700' : 'text-slate-500'}`}>{value.length}/{MAX_LEN}</span>
        <Button type="submit" disabled={disabled || !trimmed || tooLong}>Send</Button>
      </div>
    </form>
  );
}
