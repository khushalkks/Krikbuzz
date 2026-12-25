export function isNotificationSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export async function requestWicketNotificationPermission() {
  if (!isNotificationSupported()) return 'unsupported';
  if (window.Notification.permission === 'granted') return 'granted';
  try {
    return await window.Notification.requestPermission();
  } catch {
    return 'denied';
  }
}

export function triggerWicketNotification({
  matchTitle = 'Live Match',
  strikerName = 'Batter',
  bowlerName = 'Bowler',
  wicketType = 'OUT',
  scoreText = '',
} = {}) {
  if (!isNotificationSupported() || window.Notification.permission !== 'granted') {
    return false;
  }

  const title = `WICKET! ${matchTitle}`;
  const dismissal = String(wicketType || 'OUT').toLowerCase().replace(/_/g, ' ');
  const body = `${strikerName} (${dismissal}) off ${bowlerName}${scoreText ? ` • ${scoreText}` : ''}`;

  try {
    if (navigator.serviceWorker?.controller) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, { body, icon: '/favicon.svg', tag: 'wicket-alert' }))
        .catch(() => new window.Notification(title, { body, icon: '/favicon.svg' }));
    } else {
      new window.Notification(title, { body, icon: '/favicon.svg' });
    }
    return true;
  } catch {
    return false;
  }
}
