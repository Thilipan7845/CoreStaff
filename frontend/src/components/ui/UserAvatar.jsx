import { useEffect, useState } from 'react';
import { settingsApi } from '../../api/settingsApi';
import { getInitials } from '../../utils/formatters';

/**
 * Displays an authenticated user profile photo (via Bearer-fetched blob URL)
 * with graceful fallback to user initials.
 */
export default function UserAvatar({
  user,
  sizeClass = 'h-8 w-8 text-xs',
  className = '',
  refreshKey = 0,
}) {
  const [blobState, setBlobState] = useState({ key: null, url: null });
  const photoUrl = user?.has_profile_photo ? user?.profile_photo_url : null;
  const requestKey = photoUrl ? `${photoUrl}?v=${refreshKey}` : null;

  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    let createdUrl = null;
    settingsApi
      .fetchProtectedImage(requestKey)
      .then((url) => {
        if (active) {
          createdUrl = url;
          setBlobState({ key: requestKey, url });
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (active) setBlobState({ key: requestKey, url: null });
      });
    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [requestKey]);

  const blobUrl = blobState.key === requestKey ? blobState.url : null;

  if (blobUrl) {
    return (
      <img
        src={blobUrl}
        alt={user?.full_name || 'User avatar'}
        className={`${sizeClass} shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }

  return (
    <div
      className={`portal-avatar flex ${sizeClass} shrink-0 items-center justify-center rounded-full font-semibold ${className}`}
    >
      {getInitials(user?.full_name)}
    </div>
  );
}
