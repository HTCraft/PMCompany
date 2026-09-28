import { Dropdown } from 'bootstrap';

/**
 * Инициализирует Bootstrap dropdown на динамически созданных элементах.
 * При открытии перемещает .dropdown-menu в body, чтобы избежать обрезки
 * в контейнерах с overflow: hidden/auto (например, table-responsive).
 */
export function initDropdowns(root = document) {
  root.querySelectorAll('[data-bs-toggle="dropdown"]').forEach((el) => {
    if (Dropdown.getInstance(el)) return;

    const dd = new Dropdown(el, {
      popperConfig: (defaultConfig) => ({
        ...defaultConfig,
        strategy: 'fixed',
        modifiers: [
          ...(defaultConfig.modifiers || []),
          {
            name: 'preventOverflow',
            options: { boundary: 'viewport' },
          },
        ],
      }),
    });

    const menu = el.nextElementSibling;
    const parent = el.parentElement;

    // Куда вставлять меню при открытии
    let placeholder = null;

    el.addEventListener('click', (e) => {
        if (menu && menu.contains(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        dd.toggle();
      },
      true,
    );

    // При открытии — вынимаем меню из родителя и вешаем на body
    el.addEventListener('show.bs.dropdown', () => {
      if (!menu || !parent) return;
      placeholder = document.createComment('dropdown-placeholder');
      menu.parentNode.insertBefore(placeholder, menu);
      document.body.appendChild(menu);
    });

    // При закрытии — возвращаем на место
    el.addEventListener('hide.bs.dropdown', () => {
      if (!menu || !placeholder) return;
      placeholder.parentNode.insertBefore(menu, placeholder);
      placeholder.remove();
      placeholder = null;
    });
  });
}
