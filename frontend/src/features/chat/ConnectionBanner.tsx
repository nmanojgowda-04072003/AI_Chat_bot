import { useSocket } from '../auth/SocketContext';

export function ConnectionBanner() {
  const { status } = useSocket();
  if (status === 'connected') return null;
  const recovered = status === 'recovered';
  return (
    <div role="status" className={`px-3 py-1.5 text-center text-sm ${recovered ? 'bg-green-100 text-green-800' : 'bg-amber-100 text-amber-900'}`}>
      {recovered ? "You're back online" : status === 'offline' ? 'Offline. Trying to connect…' : 'Connection interrupted. Reconnecting...'}
    </div>
  );
}
