import { apiGet } from './api.js';
import { isAuthenticated } from './auth.js';

export function applyCounters(counters = {}) {
  const map = {
    chat: 'counter-chat',
    forum: 'counter-forum',
    classifieds: 'counter-classifieds',
  };
  for (const [key, id] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (!el) continue;
    const value = Number(counters[key] ?? 0);
    if (value > 0) {
      el.textContent = value > 99 ? '99+' : String(value);
      el.style.display = '';
    } else {
      el.style.display = 'none';
    }
  }
}

export async function refreshCounters() {
  if (!isAuthenticated()) {
    applyCounters({ chat: 0, forum: 0, classifieds: 0 });
    return;
  }
  try {
    const data = await apiGet('/notifications/me/counters');
    applyCounters(data);
  } catch {
    applyCounters({ chat: 0, forum: 0, classifieds: 0 });
  }
}