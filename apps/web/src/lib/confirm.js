import { Modal } from 'bootstrap';

let modalEl = null;
let modalInstance = null;
let currentResolve = null;

/**
 * Показывает модальное окно подтверждения в стиле Bootstrap/AdminLTE.
 * Возвращает Promise<boolean>.
 *
 * @param {Object} options
 * @param {string} options.title - заголовок окна
 * @param {string} options.message - текст сообщения
 * @param {string} [options.confirmText] - текст кнопки подтверждения
 * @param {string} [options.cancelText] - текст кнопки отмены
 * @param {string} [options.variant] - Bootstrap-вариант кнопки: 'danger', 'primary', 'warning'
 * @returns {Promise<boolean>}
 */
export function confirmDialog({
  title = 'Подтверждение',
  message = 'Вы уверены?',
  confirmText = 'Подтвердить',
  cancelText = 'Отмена',
  variant = 'danger',
} = {}) {
  ensureModal();

  // Заполняем содержимое
  modalEl.querySelector('[data-confirm-title]').textContent = title;
  modalEl.querySelector('[data-confirm-message]').textContent = message;
  const confirmBtn = modalEl.querySelector('[data-confirm-ok]');
  confirmBtn.textContent = confirmText;
  confirmBtn.className = `btn btn-${variant}`;
  modalEl.querySelector('[data-confirm-cancel]').textContent = cancelText;

  // Сбрасываем предыдущий resolve, если был
  if (currentResolve) {
    currentResolve(false);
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
        <div class="modal-header">
          <h5 class="modal-title" data-confirm-title>Подтверждение</h5>
          <button type="button" class="btn-close" data-bs-dismiss="modal"
                  aria-label="Закрыть"></button>
        </div>
        <div class="modal-body">
          <p class="mb-0" data-confirm-message></p>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary"
                  data-bs-dismiss="modal" data-confirm-cancel>Отмена</button>
          <button type="button" class="btn btn-danger"
                  data-confirm-ok>Подтвердить</button>
        </div>
      </div>
    </div>
  `;
  document.body.appendChild(modalEl);

  modalInstance = new Modal(modalEl, {
    backdrop: 'static',
    keyboard: true,
  });

  // Подтверждение
  modalEl.querySelector('[data-confirm-ok]').addEventListener('click', () => {
    if (currentResolve) {
      currentResolve(true);
      currentResolve = null;
    }
    modalInstance.hide();
  });

  // Отмена — по кнопке или закрытию окна
  modalEl.addEventListener('hidden.bs.modal', () => {
    if (currentResolve) {
      currentResolve(false);
      currentResolve = null;
    }
  });
}