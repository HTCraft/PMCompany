import { Modal } from 'bootstrap';

let modalEl = null;
let modalInstance = null;
let currentResolve = null;

/**
 * Показывает модальное окно с полем ввода в стиле Bootstrap/AdminLTE.
 * Возвращает Promise<string | null>.
 *
 * - Если пользователь нажал «Сохранить» — возвращает введённое значение.
 * - Если отменил, закрыл крестиком или нажал Esc — возвращает null.
 *
 * @param {Object} options
 * @param {string} options.title - заголовок окна
 * @param {string} [options.message] - подпись к полю ввода
 * @param {string} [options.value] - начальное значение
 * @param {string} [options.placeholder]
 * @param {string} [options.confirmText]
 * @param {string} [options.cancelText]
 * @param {number} [options.maxLength]
 * @returns {Promise<string | null>}
 */
export function promptDialog({
  title = 'Введите значение',
  message = '',
  value = '',
  placeholder = '',
  confirmText = 'Сохранить',
  cancelText = 'Отмена',
  maxLength = 200,
} = {}) {
  ensureModal();

  const titleEl = modalEl.querySelector('[data-prompt-title]');
  const messageEl = modalEl.querySelector('[data-prompt-message]');
  const input = modalEl.querySelector('[data-prompt-input]');
  const confirmBtn = modalEl.querySelector('[data-prompt-ok]');
  const cancelBtn = modalEl.querySelector('[data-prompt-cancel]');

  titleEl.textContent = title;

  if (message) {
    messageEl.textContent = message;
    messageEl.classList.remove('d-none');
  } else {
    messageEl.textContent = '';
    messageEl.classList.add('d-none');
  }

  input.value = value;
  input.placeholder = placeholder;
  input.maxLength = maxLength;

  confirmBtn.textContent = confirmText;
  cancelBtn.textContent = cancelText;

  // Сбрасываем предыдущий resolve
  if (currentResolve) {
    currentResolve(null);
    currentResolve = null;
  }

  return new Promise((resolve) => {
    currentResolve = resolve;
    modalInstance.show();
  });
}

function ensureModal() {
  if (modalEl) return;

  modalEl = document.createElement('div');
  modalEl.className = 'modal fade';
  modalEl.tabIndex = -1;
  modalEl.setAttribute('aria-hidden', 'true');
  modalEl.innerHTML = `
    <div class="modal-dialog modal-dialog-centered">
      <div class="modal-content">
        <form data-prompt-form novalidate>
          <div class="modal-header">
            <h5 class="modal-title" data-prompt-title>Ввод</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"
                    aria-label="Закрыть"></button>
          </div>
          <div class="modal-body">
            <p class="text-muted small d-none" data-prompt-message></p>
            <input type="text" class="form-control" data-prompt-input />
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary"
                    data-bs-dismiss="modal" data-prompt-cancel>Отмена</button>
            <button type="submit" class="btn btn-primary" data-prompt-ok>Сохранить</button>
          </div>
        </form>
      </div>
    </div>
  `;
  document.body.appendChild(modalEl);

  modalInstance = new Modal(modalEl, {
    backdrop: 'static',
    keyboard: true,
  });

  const form = modalEl.querySelector('[data-prompt-form]');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = modalEl.querySelector('[data-prompt-input]');
    const val = input.value.trim();
    if (!val) return; // пустое значение не отправляем

    if (currentResolve) {
      currentResolve(val);
      currentResolve = null;
    }
    modalInstance.hide();
  });

  // Автофокус и выделение текста при открытии
  modalEl.addEventListener('shown.bs.modal', () => {
    const input = modalEl.querySelector('[data-prompt-input]');
    input.focus();
    input.select();
  });

  // При закрытии (Esc, крестик, backdrop) — возвращаем null
  modalEl.addEventListener('hidden.bs.modal', () => {
    if (currentResolve) {
      currentResolve(null);
      currentResolve = null;
    }
  });
}