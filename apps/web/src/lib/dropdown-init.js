import { Dropdown } from 'bootstrap';

/**
 * Инициализирует Bootstrap dropdown на динамически созданных элементах.
 * Использует capture-фазу, чтобы опередить AdminLTE JS.
 *
 * Вызывать после каждого рендера DOM с dropdown.
 */
export function initDropdowns(root = document) {
  root.querySelectorAll('[data-bs-toggle="dropdown"]').forEach((el) => {
    if (Dropdown.getInstance(el)) return;
    const dd = new Dropdown(el);

    el.addEventListener(
      'click',
      (e) => {
        e.preventDefault();
        e.stopPropagation();
        dd.toggle();
      },
      true,
    );
  });
}