import { apiPost } from '../lib/api.js';
import { setAccessToken, setCurrentUser } from '../lib/auth.js';
import { toast, withLoading } from '../lib/ui.js';

const form = document.getElementById('register-form');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const passwordConfirmInput = document.getElementById('passwordConfirm');
const errorBox = document.getElementById('register-error');
const submitBtn = document.getElementById('register-btn');

// Шаг 2: подтверждение email кодом из письма
const boxMsg = document.getElementById('register-box-msg');
const verifyForm = document.getElementById('verify-form');
const verifyEmailEl = document.getElementById('verify-email');
const verifyCodeInput = document.getElementById('verify-code');
const verifyErrorBox = document.getElementById('verify-error');
const verifyBtn = document.getElementById('verify-btn');
const resendBtn = document.getElementById('resend-btn');
const verifyBackBtn = document.getElementById('verify-back-btn');

const RESEND_COOLDOWN_SEC = 60;
let pendingEmail = null;
let resendTimer = null;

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

      // Аккаунт создан неактивным — просим ввести код из письма
      showVerifyStep(result.email || email);
      startResendCooldown();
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

// ============================================================
// Шаг 2: подтверждение email
// ============================================================
verifyForm.addEventListener(
  'submit',
  withLoading(verifyBtn, async (event) => {
    event.preventDefault();
    hideVerifyError();

    const code = verifyCodeInput.value.trim();
    if (!/^\d{6}$/.test(code)) {
      showVerifyError('Введите 6-значный код из письма');
      return;
    }

    try {
      const result = await apiPost('/auth/verify-email', {
        email: pendingEmail,
        code,
      });

      setAccessToken(result.accessToken);
      setCurrentUser(result.user);

      toast('Email подтверждён, регистрация завершена', 'success');
      window.location.href = '/profile.html';
    } catch (e) {
      showVerifyError(e.message || 'Не удалось подтвердить email');
    }
  }),
);

resendBtn.addEventListener('click', async () => {
  hideVerifyError();
  resendBtn.disabled = true;
  try {
    await apiPost('/auth/resend-verification', { email: pendingEmail });
    toast('Если email ожидает подтверждения, мы отправили новый код', 'success');
    startResendCooldown();
  } catch (e) {
    showVerifyError(e.message || 'Не удалось отправить код');
    resendBtn.disabled = false;
  }
});

verifyBackBtn.addEventListener('click', () => {
  stopResendCooldown();
  pendingEmail = null;
  verifyForm.classList.add('d-none');
  form.classList.remove('d-none');
  boxMsg.textContent = 'Регистрация нового пользователя';
});

function showVerifyStep(email) {
  pendingEmail = email;
  verifyEmailEl.textContent = email;
  verifyCodeInput.value = '';
  hideVerifyError();
  form.classList.add('d-none');
  verifyForm.classList.remove('d-none');
  boxMsg.textContent = 'Подтверждение email';
  verifyCodeInput.focus();
}

function startResendCooldown() {
  stopResendCooldown();
  let left = RESEND_COOLDOWN_SEC;
  resendBtn.disabled = true;
  resendBtn.textContent = `Отправить код ещё раз (${left} с)`;
  resendTimer = setInterval(() => {
    left -= 1;
    if (left <= 0) {
      stopResendCooldown();
      return;
    }
    resendBtn.textContent = `Отправить код ещё раз (${left} с)`;
  }, 1000);
}

function stopResendCooldown() {
  if (resendTimer) clearInterval(resendTimer);
  resendTimer = null;
  resendBtn.disabled = false;
  resendBtn.textContent = 'Отправить код ещё раз';
}

function showVerifyError(message) {
  verifyErrorBox.textContent = message;
  verifyErrorBox.classList.remove('d-none');
}

function hideVerifyError() {
  verifyErrorBox.textContent = '';
  verifyErrorBox.classList.add('d-none');
}

// Переход со страницы входа (/register.html?verify=email) —
// показываем ввод кода сразу; новый код можно запросить кнопкой
(function openVerifyFromQuery() {
  const email = new URLSearchParams(window.location.search).get('verify');
  if (email) showVerifyStep(email);
})();
