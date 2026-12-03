import { apiPost } from '../lib/api.js';
import { toast, withLoading } from '../lib/ui.js';

const form = document.getElementById('reset-form');
const passwordInput = document.getElementById('password');
const passwordConfirmInput = document.getElementById('passwordConfirm');
const errorBox = document.getElementById('reset-error');
const doneBox = document.getElementById('reset-done');
const submitBtn = document.getElementById('reset-btn');

// Токен приходит во фрагменте ссылки (#token=...). Забираем в память и
// убираем из адресной строки, чтобы он не остался в истории браузера.
const token = new URLSearchParams(window.location.hash.slice(1)).get('token');
history.replaceState(null, '', window.location.pathname);

if (!token) {
  form.classList.add('d-none');
  showError('Ссылка недействительна. Запросите сброс пароля заново');
}

form.addEventListener(
  'submit',
  withLoading(submitBtn, async (event) => {
    event.preventDefault();
    errorBox.classList.add('d-none');

    const password = passwordInput.value;
    if (password.length < 8) {
      showError('Пароль должен быть не короче 8 символов');
      return;
    }
    if (password !== passwordConfirmInput.value) {
      showError('Пароли не совпадают');
      return;
    }

    try {
      const result = await apiPost('/auth/reset-password', { token, password });

      form.classList.add('d-none');
      doneBox.textContent = result?.message || 'Пароль изменён. Войдите с новым паролем';
      doneBox.classList.remove('d-none');
      toast('Пароль изменён', 'success');
      setTimeout(() => {
        window.location.href = '/login.html';
      }, 2000);
    } catch (e) {
      showError(e.message || 'Не удалось изменить пароль');
    }
  }),
);

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove('d-none');
}
