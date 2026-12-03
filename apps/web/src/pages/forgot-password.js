import { apiPost } from '../lib/api.js';
import { withLoading } from '../lib/ui.js';

const form = document.getElementById('forgot-form');
const emailInput = document.getElementById('email');
const errorBox = document.getElementById('forgot-error');
const doneBox = document.getElementById('forgot-done');
const submitBtn = document.getElementById('forgot-btn');

form.addEventListener(
  'submit',
  withLoading(submitBtn, async (event) => {
    event.preventDefault();
    errorBox.classList.add('d-none');

    const email = emailInput.value.trim();
    if (!email) {
      showError('Укажите email');
      return;
    }

    try {
      const result = await apiPost('/auth/forgot-password', { email });
      // Ответ одинаковый независимо от того, есть ли такой email
      form.classList.add('d-none');
      doneBox.textContent =
        result?.message ||
        'Если такой email зарегистрирован, мы отправили на него ссылку для сброса пароля';
      doneBox.classList.remove('d-none');
    } catch (e) {
      showError(e.message || 'Не удалось отправить ссылку');
    }
  }),
);

function showError(message) {
  errorBox.textContent = message;
  errorBox.classList.remove('d-none');
}
