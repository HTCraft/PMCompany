import { apiPost } from '../lib/api.js';
import { setAccessToken, setCurrentUser } from '../lib/auth.js';
import { toast, withLoading } from '../lib/ui.js';

const form = document.getElementById('register-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const passwordConfirmInput = document.getElementById('passwordConfirm');
const errorBox = document.getElementById('register-error');
const submitBtn = document.getElementById('register-btn');

form.addEventListener(
  'submit',
  withLoading(submitBtn, async (event) => {
    event.preventDefault();
    hideError();

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    const passwordConfirm = passwordConfirmInput.value;

    if (!email || !password) {
      showError('Заполните email и пароль');
      return;
    }

    if (password.length < 8) {
      showError('Пароль должен быть не короче 8 символов');
      return;
    }

    if (password !== passwordConfirm) {
      showError('Пароли не совпадают');
      return;
    }

    try {
      const result = await apiPost('/auth/register', { email, password });

      setAccessToken(result.accessToken);
      setCurrentUser(result.user);

      toast('Регистрация прошла успешно', 'success');
      window.location.href = '/profile.html';
    } catch (e) {
      showError(e.message || 'Не удалось зарегистрироваться');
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