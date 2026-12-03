import { apiPost } from '../lib/api.js';
import { setAccessToken, setCurrentUser } from '../lib/auth.js';
import { tryRefresh } from '../lib/api.js';
import { toast, withLoading } from '../lib/ui.js';

const form = document.getElementById('login-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const errorBox = document.getElementById('login-error');
const submitBtn = document.getElementById('login-btn');

/**
 * При загрузке страницы: если пользователь уже аутентифицирован
 * (есть валидная refresh-cookie), редиректим без формы.
 */
(async function checkAlreadyLoggedIn() {
  const refreshed = await tryRefresh();
  if (refreshed) {
    redirectAfterLogin();
  }
})();

form.addEventListener(
  'submit',
  withLoading(submitBtn, async (event) => {
    event.preventDefault();
    hideError();

    const email = emailInput.value.trim();
    const password = passwordInput.value;

    if (!email || !password) {
      showError('Заполните email и пароль');
      return;
    }

    try {
      const result = await apiPost('/auth/login', { email, password });

      setAccessToken(result.accessToken);
      setCurrentUser(result.user);

      toast('Вход выполнен', 'success');
      redirectAfterLogin();
    } catch (e) {
      if (e.code === 'EMAIL_NOT_VERIFIED') {
        // Пароль верный, но email не подтверждён — ведём на ввод кода
        window.location.href = `/register.html?verify=${encodeURIComponent(email)}`;
        return;
      }
      showError(e.message || 'Не удалось войти');
    }
  }),
);

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove('d-none');
}

function hideError() {
  errorBox.textContent = '';
  errorBox.classList.add('d-none');
}

function redirectAfterLogin() {
  const params = new URLSearchParams(window.location.search);
  const next = params.get('next');
  window.location.href = next || '/profile.html';
}