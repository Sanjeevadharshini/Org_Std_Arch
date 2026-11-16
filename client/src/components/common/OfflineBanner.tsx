import React, { useEffect, useState } from 'react';
import { useOnlineStatus } from '../../hooks';
import { WifiOff, Wifi } from 'lucide-react';

export const OfflineBanner: React.FC = () => {
  const { isOnline, wasOffline } = useOnlineStatus();
  const [showRestored, setShowRestored] = useState<boolean>(false);

  useEffect(() => {
    if (isOnline && wasOffline) {
      setShowRestored(true);
      const timer = setTimeout(() => {
        setShowRestored(false);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [isOnline, wasOffline]);

  if (!isOnline) {
    return (
      <div
        role="alert"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 9999,
          backgroundColor: 'var(--danger)',
          color: 'var(--color-white)',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          fontSize: '14px',
          fontWeight: 600,
          boxShadow: 'var(--card-shadow)'
        }}
      >
        <WifiOff size={18} />
        <span>You are currently offline. Changes may not be saved until your connection is restored.</span>
      </div>
    );
  }

  if (showRestored) {
    return (
      <div
        role="status"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 9999,
          backgroundColor: 'var(--success)',
          color: 'var(--color-white)',
          padding: '10px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '10px',
          fontSize: '14px',
          fontWeight: 600,
          boxShadow: 'var(--card-shadow)'
        }}
      >
        <Wifi size={18} />
        <span>Internet connection restored. You are back online.</span>
      </div>
    );
  }

  return null;
};
