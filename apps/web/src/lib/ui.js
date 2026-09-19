import { Toast } from 'bootstrap';

/**
 * Уведомления в стиле AdminLTE (toast).
 */
export function toast(message, type = 'info') {
  const container = ensureToastContainer();
  const el = document.createElement('div');
  el.className = `toast align-items-center text-bg-${mapType(type)} border-0`;
  el.setAttribute('role', 'alert');
  el.innerHTML = `
    <div class="d-flex">
      <div class="toast-body">${escapeHtml(message)}</div>
      <button type="button" class="btn-close btn-close-white me-2 m-auto"
              data-bs-dismiss="toast"></button>
    </div>
  `;
  container.appendChild(el);
  //const t = new window.bootstrap.Toast(el, { delay: 4000 });
  const t = new Toast(el, { delay: 4000 });
  t.show();
  el.addEventListener('hidden.bs.toast', () => el.remove());
}

function ensureToastContainer() {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    container.className =
      'toast-container position-fixed top-0 end-0 p-3';
    document.body.appendChild(container);
  }
  return container;
}

function mapType(type) {
  switch (type) {
    case 'success': return 'success';
    case 'error': return 'danger';
    case 'warning': return 'warning';
    default: return 'primary';
  }
}

export function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Блокировка кнопки на время запроса.
 */
export function withLoading(button, fn) {
  return async (...args) => {
    const original = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `
      <span class="spinner-border spinner-border-sm me-2"></span>
      Подождите...
    `;
    try {
      return await fn(...args);
    } finally {
      button.disabled = false;
      button.innerHTML = original;
    }
  };
}
