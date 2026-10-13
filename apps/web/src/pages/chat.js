import { apiGet, apiPatch, apiDelete, apiPost } from '../lib/api.js';
import { requireAuth } from '../lib/guard.js';
import { getCurrentUser } from '../lib/auth.js';
import { renderLayout } from '../lib/layout.js';
import { escapeHtml } from '../lib/format.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { toast, withLoading } from '../lib/ui.js';
import {
  connectChatSocket,
  disconnectChatSocket,
  on,
  emit,
} from '../lib/chat-socket.js';
import {
  formatUserName,
  formatRelative,
  formatDateTime,
} from '../lib/format.js';
import { Modal } from 'bootstrap';
import { renderAvatar } from '../lib/avatar.js';

const state = {
  rooms: [],
  currentRoomId: null,
  currentRoom: null,
  messages: [],
  members: [],
  onlineUserIds: new Set(),
  typingUsers: new Map(), // userId -> { name, expiresAt }
  editingMessageId: null,
  messagePagination: {
    page: 1,
    pages: 1,
    limit: 50,
  },
  typingTimeout: null,
};

let socket;

(async function init() {
  try {
    const user = await requireAuth();

    renderLayout({
      title: 'Чат',
      activeMenu: 'chat',
      contentHtml: renderShell(),
    });

    // Подключаем WebSocket
    try {
      socket = connectChatSocket();
      setupSocketListeners();
    } catch (e) {
      console.error('Не удалось подключиться к чату:', e);
      toast('Не удалось подключиться к чату', 'error');
    }

    // Загружаем комнаты
    await loadRooms();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка
// ============================================================

function renderShell() {
  return `
    <div class="row g-0" style="height: calc(100vh - 160px); min-height: 500px;">
      <!-- Список комнат -->
      <div class="col-md-3 border-end" style="overflow-y: auto;">
        <div class="p-3 border-bottom">
          <h5 class="mb-0">
            <i class="bi bi-chat-dots me-2"></i> Комнаты
          </h5>
        </div>
        <div id="rooms-list">
          <div class="text-center text-muted py-5">
            <div class="spinner-border spinner-border-sm" role="status"></div>
          </div>
        </div>
      </div>

      <!-- Область чата -->
      <div class="col-md-6 col-lg-7 d-flex flex-column border-end" id="chat-area">
        <div class="text-center text-muted py-5 my-auto">
          <i class="bi bi-chat-square-dots fs-1"></i>
          <p class="mt-3">Выберите комнату, чтобы начать общение</p>
        </div>
      </div>

      <!-- Панель участников -->
      <div class="col-md-3 col-lg-2 d-none d-md-block"
           style="overflow-y: auto; background: var(--bs-tertiary-bg);">
        <div id="members-panel">
          <div class="p-3 text-center text-muted small">
            Выберите комнату
          </div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// Список комнат
// ============================================================

async function loadRooms() {
  const container = document.getElementById('rooms-list');

  try {
    state.rooms = await apiGet('/chat/rooms');
    renderRooms();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderRooms() {
  const container = document.getElementById('rooms-list');

  if (!state.rooms.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <p>Доступных комнат нет</p>
      </div>
    `;
    return;
  }

  container.innerHTML = state.rooms
    .map((room) => {
      const active = state.currentRoomId === room.id;
      return `
        <a href="#"
           class="d-block p-3 text-decoration-none text-body border-bottom ${active ? 'bg-body-secondary' : ''}"
           data-room-id="${room.id}">
          <div class="d-flex justify-content-between align-items-start">
            <div class="flex-grow-1 min-width-0">
              <div class="fw-medium">
                ${room.isSystem ? '<i class="bi bi-broadcast me-1 text-primary"></i>' : ''}
                ${escapeHtml(room.displayName)}
              </div>
              ${
                room.description
                  ? `<div class="text-muted small text-truncate">${escapeHtml(room.description)}</div>`
                  : ''
              }
              <div class="text-muted small mt-1">
                <i class="bi bi-people me-1"></i> ${room._count?.members ?? 0}
              </div>
            </div>
            ${
              room.unreadCount > 0
                ? `
              <span class="badge text-bg-primary rounded-pill ms-2">
                ${room.unreadCount}
              </span>
            `
                : ''
            }
          </div>
        </a>
      `;
    })
    .join('');

  container.querySelectorAll('[data-room-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      selectRoom(el.dataset.roomId);
    });
  });
}

// ============================================================
// Выбор комнаты
// ============================================================

async function selectRoom(roomId) {
  if (state.currentRoomId === roomId) return;

  state.currentRoomId = roomId;
  state.currentRoom = state.rooms.find((r) => r.id === roomId);
  state.messages = [];
  state.editingMessageId = null;
  state.typingUsers.clear();

  renderRooms();
  renderChatArea();

    // Загружаем сообщения и участников
  await Promise.all([loadMessages(), loadMembers()]);

  // Запрашиваем онлайн-статусы участников
  if (socket?.connected) {
    try {
      const res = await emit('room:online-members', {
        roomId: state.currentRoomId,
      });
      if (res?.ok && Array.isArray(res.onlineUserIds)) {
        state.onlineUserIds = new Set(res.onlineUserIds);
      }
    } catch {
      // игнорируем
    }
  }

  renderMembersPanel();
  // Помечаем прочитанным
  try {
    await apiGet(`/chat/rooms/${roomId}`); // проверка доступа
    await apiPost(`/chat/rooms/${roomId}/read`, {});
  } catch (e) {
    // игнорируем
  }

  // Помечаем прочитанным через WebSocket
  if (socket?.connected) {
    emit('room:read', { roomId }).catch(() => {});
  }
}

async function loadMessages() {
  const roomId = state.currentRoomId;
  if (!roomId) return;

  try {
    const data = await apiGet(
      `/chat/rooms/${roomId}/messages?page=${state.messagePagination.page}&limit=${state.messagePagination.limit}`,
    );
    state.messages = data.items;
    state.messagePagination.pages = data.pages;
    renderMessages();
  } catch (e) {
    toast(e.message || 'Не удалось загрузить сообщения', 'error');
  }
}

async function loadMembers() {
  const roomId = state.currentRoomId;
  if (!roomId) return;

  try {
    state.members = await apiGet(`/chat/rooms/${roomId}/members`);
  } catch {
    state.members = [];
  }
}

// ============================================================
// Рендер области чата
// ============================================================

function renderChatArea() {
  const container = document.getElementById('chat-area');
  if (!state.currentRoom) return;

  const room = state.currentRoom;

  container.innerHTML = `
        <!-- Заголовок комнаты -->
    <div class="p-3 border-bottom d-flex justify-content-between align-items-center">
      <div>
        <h5 class="mb-0">${escapeHtml(room.displayName)}</h5>
        ${
          room.description
            ? `<div class="text-muted small">${escapeHtml(room.description)}</div>`
            : ''
        }
      </div>
      <div class="text-muted small text-end">
        <div>
          <i class="bi bi-people me-1"></i> ${state.members.length}
        </div>
        <div class="text-success">
          <i class="bi bi-circle-fill me-1" style="font-size: 8px;"></i>
          <span id="online-count">${state.onlineUserIds.size}</span> онлайн
        </div>
      </div>
    </div>

    <!-- Лента сообщений -->
    <div class="flex-grow-1 p-3" id="messages-container"
         style="overflow-y: auto;">
      <div class="text-center text-muted py-5">
        <div class="spinner-border spinner-border-sm" role="status"></div>
      </div>
    </div>

    <!-- Индикатор печати -->
    <div class="px-3 py-1 text-muted small" id="typing-indicator"
         style="min-height: 24px;"></div>

        <!-- Форма отправки -->
    <div class="p-3 border-top">
      <form id="message-form">
        <div class="input-group">
          <div class="dropdown">
            <button type="button" class="btn btn-outline-secondary"
                    data-bs-toggle="dropdown" data-bs-strategy="fixed"
                    title="Прикрепить файл">
              <i class="bi bi-paperclip"></i>
            </button>
            <ul class="dropdown-menu">
              <li>
                <button type="button" class="dropdown-item" id="attach-image-btn">
                  <i class="bi bi-image me-2"></i> Изображение
                </button>
              </li>
              <li>
                <button type="button" class="dropdown-item" id="attach-video-btn">
                  <i class="bi bi-camera-video me-2"></i> Видео
                </button>
              </li>
            </ul>
          </div>

          <textarea class="form-control" id="message-input"
                    rows="1" placeholder="Введите сообщение..."
                    maxlength="4000"
                    style="resize: none; overflow-y: hidden;"></textarea>

          <button type="submit" id="send-btn" class="btn btn-primary">
            <i class="bi bi-send"></i>
          </button>
        </div>
        <div class="form-text">
          Enter — отправить, Shift+Enter — новая строка. Файлы можно перетаскивать в чат.
        </div>

        <!-- Скрытые input-ы для выбора файлов -->
        <input type="file" id="file-image-input"
               accept="image/jpeg,image/png,image/webp,image/gif" class="d-none" />
        <input type="file" id="file-video-input"
               accept="video/*" class="d-none" />

        <!-- Прогресс загрузки -->
        <div id="upload-progress" class="mt-2 d-none">
          <div class="d-flex align-items-center gap-2">
            <div class="spinner-border spinner-border-sm text-primary" role="status"></div>
            <span class="small text-muted" id="upload-progress-label">Загрузка...</span>
          </div>
        </div>
      </form>
    </div>
  `;

  bindChatArea();
  initDropdowns(container);
  renderMessages();
}

function bindChatArea() {
  const form = document.getElementById('message-form');
  const input = document.getElementById('message-input');
  const sendBtn = document.getElementById('send-btn');

  // Автоувеличение textarea
  input.addEventListener('input', () => {
    input.style.height = 'auto';
    input.style.height = Math.min(input.scrollHeight, 150) + 'px';
    handleTyping();
  });

  // Enter — отправить, Shift+Enter — новая строка
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      form.requestSubmit();
    }
  });

  // Отправка текстового сообщения
  form.addEventListener(
    'submit',
    withLoading(sendBtn, async (e) => {
      e.preventDefault();
      const content = input.value.trim();
      if (!content) return;

      try {
        if (socket?.connected) {
          const res = await emit('message:send', {
            roomId: state.currentRoomId,
            content,
          });
          if (res?.ok) {
            input.value = '';
            input.style.height = 'auto';
          } else {
            throw new Error('Не удалось отправить');
          }
        } else {
          const { apiPost } = await import('../lib/api.js');
          await apiPost(`/chat/rooms/${state.currentRoomId}/messages`, {
            content,
          });
          input.value = '';
          input.style.height = 'auto';
          await loadMessages();
        }
      } catch (err) {
        toast(err.message || 'Не удалось отправить', 'error');
      }
    }),
  );

  // Кнопки прикрепления
  const attachImageBtn = document.getElementById('attach-image-btn');
  const attachVideoBtn = document.getElementById('attach-video-btn');
  const imageInput = document.getElementById('file-image-input');
  const videoInput = document.getElementById('file-video-input');

  attachImageBtn?.addEventListener('click', () => imageInput.click());
  attachVideoBtn?.addEventListener('click', () => videoInput.click());

  imageInput?.addEventListener('change', () => {
    if (imageInput.files.length) {
      handleFileUpload(imageInput.files[0]);
      imageInput.value = '';
    }
  });

  videoInput?.addEventListener('change', () => {
    if (videoInput.files.length) {
      handleFileUpload(videoInput.files[0]);
      videoInput.value = '';
    }
  });

  // Drag-n-drop на область чата
  bindDragAndDrop();
}

// ============================================================
// Рендер сообщений
// ============================================================
function renderMessage(message, currentUserId) {
  const isOwn = message.authorId === currentUserId;
  const isDeleted = message.isDeleted;
  const isEditing = state.editingMessageId === message.id;
  const isOnline = state.onlineUserIds.has(message.authorId);

  const authorName = isDeleted
    ? 'Удалено'
    : formatUserName(message.author);

  const avatarLetter = isDeleted
    ? '×'
    : (authorName ?? '?').charAt(0).toUpperCase();

  return `
    <div class="d-flex mb-3 ${isOwn ? 'flex-row-reverse' : ''}"
      data-message-id="${message.id}">
      <div class="flex-shrink-0 me-2 ${isOwn ? 'ms-2 me-0' : ''}" style="position: relative;">
        ${renderAvatar(message.author || { email: 'x' }, { size: 36, imageSize: 'small', bgClass: isOwn ? 'text-bg-primary' : 'text-bg-secondary' })}
        ${isOnline ? '<span class="position-absolute bg-success rounded-circle border border-white" style="width: 10px; height: 10px; bottom: 0; right: 8px;"></span>' : ''}
      </div>
      <div class="flex-grow-1 min-width-0" style="max-width: 75%;">
        <div class="small text-muted mb-1 ${isOwn ? 'text-end' : ''}">
          <strong>${escapeHtml(authorName ?? '—')}</strong>
          <span class="ms-2">${formatRelative(message.createdAt)}</span>
          ${message.editedAt ? '<span class="ms-1 fst-italic">(изменено)</span>' : ''}
        </div>
                ${
          isEditing
            ? renderEditForm(message)
            : `
          <div class="p-2 rounded ${isOwn ? 'bg-primary text-white' : 'bg-body-secondary'}">
            ${
              !isDeleted && message.attachments && message.attachments.length > 0
                ? `<div class="mb-2">${message.attachments.map((a) => renderAttachment(a, isOwn)).join('')}</div>`
                : ''
            }
            ${
              isDeleted
                ? '<div><em>[Сообщение удалено]</em></div>'
                : message.content
                  ? `<div style="white-space: pre-wrap; word-wrap: break-word;">${escapeHtml(message.content)}</div>`
                  : ''
            }
          </div>
        `
        }
        ${
          !isDeleted && !isEditing && isOwn
            ? `
          <div class="small mt-1 ${isOwn ? 'text-end' : ''}">
            <button type="button" class="btn btn-link btn-sm p-0 text-muted"
                    data-action="edit" data-id="${message.id}">Изменить</button>
            <button type="button" class="btn btn-link btn-sm p-0 text-muted ms-2"
                    data-action="delete" data-id="${message.id}">Удалить</button>
          </div>
        `
            : ''
        }
      </div>
    </div>
  `;
}

function renderMessages() {
  const container = document.getElementById('messages-container');
  if (!container) return;

  if (!state.messages.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <p>Сообщений пока нет. Начните общение!</p>
      </div>
    `;
    return;
  }

  const currentUserId = getCurrentUser()?.id;
  const wasAtBottom = isScrolledToBottom(container);
  const oldScrollHeight = container.scrollHeight;

  const hasMore = state.messagePagination.pages > state.messagePagination.page;

  container.innerHTML = `
    ${
      hasMore
        ? `
      <div class="text-center mb-3">
        <button type="button" class="btn btn-sm btn-outline-secondary"
                id="load-more-btn">
          <i class="bi bi-arrow-up me-1"></i> Загрузить ещё
        </button>
      </div>
    `
        : `
      <div class="text-center text-muted small mb-3">
        <em>Начало истории</em>
      </div>
    `
    }
    ${state.messages.map((m) => renderMessage(m, currentUserId)).join('')}
  `;

  bindMessageActions();
  bindAttachmentImages();

  const loadMoreBtn = document.getElementById('load-more-btn');
  if (loadMoreBtn) {
    loadMoreBtn.addEventListener('click', loadMoreMessages);
  }

  // Скроллим: вниз при новых сообщениях, или сохраняем позицию при подгрузке
  if (wasAtBottom) {
    container.scrollTop = container.scrollHeight;
  } else {
    // Сохраняем относительную позицию при добавлении старых сообщений сверху
    const newScrollHeight = container.scrollHeight;
    container.scrollTop = newScrollHeight - oldScrollHeight + container.scrollTop;
  }
}

/**
 * Рендерит одно вложение — изображение или видео.
 */
function renderAttachment(att, isOwn) {
  const url = getAttachmentUrl(att);

  if (att.type === 'IMAGE') {
    return `
      <div class="mb-2">
        <img src="${url}"
             alt="${escapeHtml(att.originalName)}"
             class="img-fluid rounded cursor-pointer"
             style="max-width: 320px; max-height: 320px; object-fit: cover; cursor: zoom-in;"
             data-attachment-image="${url}"
             loading="lazy" />
      </div>
    `;
  }

  if (att.type === 'VIDEO') {
    const previewUrl = getPreviewUrl(att);
    return `
      <div class="mb-2">
        <video controls
               preload="metadata"
               poster="${previewUrl || ''}"
               class="rounded"
               style="max-width: 400px; max-height: 320px; background: #000;">
          <source src="${url}" type="${escapeHtml(att.mimeType)}" />
          Ваш браузер не поддерживает видео.
        </video>
        <div class="small mt-1 ${isOwn ? 'text-white-50' : 'text-muted'}">
          <i class="bi bi-camera-video me-1"></i>
          ${escapeHtml(att.originalName)} · ${formatFileSize(att.size)}
        </div>
      </div>
    `;
  }

  // Прочие файлы — ссылка на скачивание
  return `
    <div class="mb-2">
      <a href="${url}" target="_blank" rel="noopener"
         class="${isOwn ? 'text-white' : ''} text-decoration-none">
        <i class="bi bi-paperclip me-1"></i>
        ${escapeHtml(att.originalName)}
      </a>
      <span class="small ${isOwn ? 'text-white-50' : 'text-muted'}">
        (${formatFileSize(att.size)})
      </span>
    </div>
  `;
}

/**
 * Открывает изображение в лайтбоксе (модальное окно).
 */
function openImageLightbox(url) {
  let modalEl = document.getElementById('image-lightbox');

  if (!modalEl) {
    modalEl = document.createElement('div');
    modalEl.id = 'image-lightbox';
    modalEl.className = 'modal fade';
    modalEl.tabIndex = -1;
    modalEl.innerHTML = `
      <div class="modal-dialog modal-dialog-centered modal-lg">
        <div class="modal-content bg-dark">
          <div class="modal-header border-0">
            <button type="button" class="btn-close btn-close-white ms-auto"
                    data-bs-dismiss="modal" aria-label="Закрыть"></button>
          </div>
          <div class="modal-body text-center p-0">
            <img id="image-lightbox-img" src="" alt=""
                 style="max-width: 100%; max-height: 80vh;" />
          </div>
        </div>
      </div>
    `;
    document.body.appendChild(modalEl);

    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) {
        Modal.getInstance(modalEl)?.hide();
      }
    });
  }

  document.getElementById('image-lightbox-img').src = url;

  // Создаём инстанс модалки один раз, потом показываем
  let instance = Modal.getInstance(modalEl);
  if (!instance) {
    instance = new Modal(modalEl);
  }
  instance.show();
}

/**
 * Привязывает клик по изображениям к лайтбоксу.
 * Вызывается после рендера сообщений.
 */
function bindAttachmentImages() {
  document.querySelectorAll('[data-attachment-image]').forEach((img) => {
    img.addEventListener('click', () => {
      openImageLightbox(img.dataset.attachmentImage);
    });
  });
}

/**
 * URL вложения — файл отдаётся через /uploads/chat/...
 */
function getAttachmentUrl(att) {
  if (att.type === 'VIDEO') {
    return `/uploads/chat/video/${att.filename}`;
  }
  return `/uploads/chat/${att.filename}`;
}

/**
 * URL превью для видео — то же имя, но с расширением .jpg.
 */
function getPreviewUrl(att) {
  if (att.type !== 'VIDEO') return null;
  const baseName = att.filename.replace(/\.[^.]+$/, '.jpg');
  return `/uploads/chat/previews/${baseName}`;
}

/**
 * Форматирует размер файла.
 */
function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  return `${(bytes / 1024 / 1024).toFixed(1)} МБ`;
}

/**
 * Подгружает следующую страницу истории (более старые сообщения).
 */
async function loadMoreMessages() {
  const btn = document.getElementById('load-more-btn');
  if (!btn || btn.disabled) return;

  btn.disabled = true;
  btn.innerHTML = `
    <span class="spinner-border spinner-border-sm me-1"></span>
    Загрузка...
  `;

  const nextPage = state.messagePagination.page + 1;

  try {
    const data = await apiGet(
      `/chat/rooms/${state.currentRoomId}/messages?page=${nextPage}&limit=${state.messagePagination.limit}`,
    );

    // Добавляем старые сообщения в начало
    state.messages = [...data.items, ...state.messages];
    state.messagePagination.page = nextPage;
    state.messagePagination.pages = data.pages;

    // Запоминаем текущую позицию скролла
    const container = document.getElementById('messages-container');
    const oldScrollHeight = container.scrollHeight;

    renderMessages();

    // После рендера восстанавливаем позицию (сдвигаем вниз на разницу высот)
    const newContainer = document.getElementById('messages-container');
    const newScrollHeight = newContainer.scrollHeight;
    newContainer.scrollTop = newScrollHeight - oldScrollHeight;
  } catch (e) {
    toast(e.message || 'Не удалось загрузить историю', 'error');
  }
}

function renderEditForm(message) {
  return `
    <form data-edit-form="${message.id}">
      <textarea class="form-control mb-2" rows="2"
                data-edit-content="${message.id}">${escapeHtml(message.content)}</textarea>
      <div class="d-flex gap-2">
        <button type="submit" class="btn btn-sm btn-primary">Сохранить</button>
        <button type="button" class="btn btn-sm btn-secondary"
                data-action="cancel-edit">Отмена</button>
      </div>
    </form>
  `;
}

function bindMessageActions() {
  const container = document.getElementById('messages-container');
  if (!container) return;

  container.querySelectorAll('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener('click', () => startEdit(btn.dataset.id));
  });

  container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => deleteMessage(btn.dataset.id));
  });

  container.querySelectorAll('[data-action="cancel-edit"]').forEach((btn) => {
    btn.addEventListener('click', () => cancelEdit());
  });

  container.querySelectorAll('[data-edit-form]').forEach((form) => {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const id = form.dataset.editForm;
      const textarea = form.querySelector(`[data-edit-content="${id}"]`);
      saveEdit(id, textarea.value.trim());
    });
  });
}

function startEdit(messageId) {
  state.editingMessageId = messageId;
  renderMessages();
}

function cancelEdit() {
  state.editingMessageId = null;
  renderMessages();
}

async function saveEdit(messageId, content) {
  if (!content) return;

  try {
    if (socket?.connected) {
      const res = await emit('message:edit', { messageId, content });
      if (!res?.ok) throw new Error('Не удалось сохранить');
    } else {
      await apiPatch(`/chat/messages/${messageId}`, { content });
      await loadMessages();
    }
    state.editingMessageId = null;
    renderMessages();
  } catch (e) {
    toast(e.message || 'Не удалось сохранить', 'error');
  }
}

async function deleteMessage(messageId) {
  const ok = await confirmDialog({
    title: 'Удаление сообщения',
    message: 'Удалить это сообщение?',
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    if (socket?.connected) {
      const res = await emit('message:delete', { messageId });
      if (!res?.ok) throw new Error('Не удалось удалить');
    } else {
      await apiDelete(`/chat/messages/${messageId}`);
      await loadMessages();
    }
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

function isScrolledToBottom(el) {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 50;
}

// ============================================================
// Индикатор печати
// ============================================================

function handleTyping() {
  if (!socket?.connected || !state.currentRoomId) return;

  // Отправляем «печатает»
  emit('room:typing', {
    roomId: state.currentRoomId,
    isTyping: true,
  }).catch(() => {});

  // Через 2 секунды без активности — «перестал печатать»
  clearTimeout(state.typingTimeout);
  state.typingTimeout = setTimeout(() => {
    emit('room:typing', {
      roomId: state.currentRoomId,
      isTyping: false,
    }).catch(() => {});
  }, 2000);
}

function renderTypingIndicator() {
  const el = document.getElementById('typing-indicator');
  if (!el) return;

  const now = Date.now();
  // Очищаем устаревшие
  for (const [userId, info] of state.typingUsers) {
    if (info.expiresAt < now) state.typingUsers.delete(userId);
  }

  if (!state.typingUsers.size) {
    el.innerHTML = '';
    return;
  }

  const names = Array.from(state.typingUsers.values()).map((i) => i.name);
  el.innerHTML = `<em>${escapeHtml(names.join(', '))} печатает...</em>`;
}

// ============================================================
// WebSocket-обработчики
// ============================================================

function setupSocketListeners() {
  on('connected', (data) => {
    // Запрашиваем онлайн-статус для текущей комнаты
    if (state.currentRoomId) {
      emit('room:online-members', { roomId: state.currentRoomId })
        .then((res) => {
          if (res?.ok && Array.isArray(res.onlineUserIds)) {
            state.onlineUserIds = new Set(res.onlineUserIds);
            renderMessages();
          }
        })
        .catch(() => {});
    }
  });

  on('message:new', ({ roomId, message }) => {
    if (roomId !== state.currentRoomId) return;
    state.messages.push(message);
    renderMessages();

    // Скроллим вниз
    const container = document.getElementById('messages-container');
    if (container) container.scrollTop = container.scrollHeight;

    // Помечаем прочитанным
    emit('room:read', { roomId }).catch(() => {});
  });

  on('message:updated', ({ roomId, message }) => {
    if (roomId !== state.currentRoomId) return;
    const idx = state.messages.findIndex((m) => m.id === message.id);
    if (idx !== -1) state.messages[idx] = message;
    renderMessages();
  });

  on('message:deleted', ({ roomId, messageId }) => {
    if (roomId !== state.currentRoomId) return;
    const idx = state.messages.findIndex((m) => m.id === messageId);
    if (idx !== -1) {
      state.messages[idx] = {
        ...state.messages[idx],
        isDeleted: true,
        content: '[Сообщение удалено]',
        author: null,
      };
    }
    renderMessages();
  });

  on('message:error', ({ message }) => {
    toast(message, 'error');
  });

  on('room:typing', ({ roomId, userId, email, isTyping }) => {
    if (roomId !== state.currentRoomId) return;
    if (userId === getCurrentUser()?.id) return;

    if (isTyping) {
      state.typingUsers.set(userId, {
        name: email || userId,
        expiresAt: Date.now() + 3000,
      });
    } else {
      state.typingUsers.delete(userId);
    }
    renderTypingIndicator();
  });

  on('user:online', ({ userId, roomId }) => {
    state.onlineUserIds.add(userId);
    updateOnlineStatus(userId, roomId);
  });

  on('user:offline', ({ userId, roomId }) => {
    state.onlineUserIds.delete(userId);
    updateOnlineStatus(userId, roomId);
  });
}

// ============================================================
// Очистка при уходе со страницы
// ============================================================

window.addEventListener('beforeunload', () => {
  disconnectChatSocket();
});

function renderMembersPanel() {
  const container = document.getElementById('members-panel');
  if (!container) return;

  if (!state.currentRoom) {
    container.innerHTML = `
      <div class="p-3 text-center text-muted small">
        Выберите комнату
      </div>
    `;
    return;
  }

  // Разделяем участников на онлайн и офлайн
  const online = [];
  const offline = [];

  for (const member of state.members) {
    if (state.onlineUserIds.has(member.userId)) {
      online.push(member);
    } else {
      offline.push(member);
    }
  }

  const renderUser = (member) => {
    const name = formatUserName(member.user) ?? '—';
    const avatar = name.charAt(0).toUpperCase();
    const isOnline = state.onlineUserIds.has(member.userId);

    return `
      <div class="d-flex align-items-center p-2 rounded mb-1">
        <div class="position-relative me-2">
          <div class="badge text-bg-secondary rounded-circle d-flex align-items-center justify-content-center"
               style="width: 28px; height: 28px; font-size: 12px;">
            ${escapeHtml(avatar)}
          </div>
          ${
            isOnline
              ? '<span class="position-absolute bg-success rounded-circle border border-white" style="width: 10px; height: 10px; bottom: -1px; right: -1px;"></span>'
              : ''
          }
        </div>
        <div class="flex-grow-1 min-width-0">
          <div class="small text-truncate">${escapeHtml(name)}</div>
          ${
            member.role !== 'MEMBER'
              ? `<div class="text-muted" style="font-size: 10px;">
                   ${member.role === 'OWNER' ? 'Владелец' : 'Модератор'}
                 </div>`
              : ''
          }
        </div>
      </div>
    `;
  };

  container.innerHTML = `
    <div class="p-3">
      ${
        online.length
          ? `
        <div class="mb-3">
          <div class="text-muted small text-uppercase fw-medium mb-2">
            Онлайн — ${online.length}
          </div>
          ${online.map(renderUser).join('')}
        </div>
      `
          : ''
      }
      ${
        offline.length
          ? `
        <div>
          <div class="text-muted small text-uppercase fw-medium mb-2">
            Офлайн — ${offline.length}
          </div>
          ${offline.map(renderUser).join('')}
        </div>
      `
          : ''
      }
    </div>
  `;
}

function updateOnlineStatus(userId, roomId) {
  if (roomId !== state.currentRoomId) return;
  renderMessages();
  renderMembersPanel();
  const counter = document.getElementById('online-count');
  if (counter) counter.textContent = state.onlineUserIds.size;
}

// ============================================================
// Загрузка вложений
// ============================================================

async function handleFileUpload(file) {
  if (!state.currentRoomId) {
    toast('Выберите комнату', 'error');
    return;
  }

  const chat = await import('../lib/chat-socket.js');
  const kind = chat.detectFileKind(file);

  if (!kind) {
    toast('Неподдерживаемый тип файла', 'error');
    return;
  }

  const validation = chat.validateFile(file, kind);
  if (!validation.ok) {
    toast(validation.error, 'error');
    return;
  }

  // Показываем прогресс
  const progressEl = document.getElementById('upload-progress');
  const progressLabel = document.getElementById('upload-progress-label');
  progressEl?.classList.remove('d-none');
  if (progressLabel) {
    progressLabel.textContent = `Загрузка ${kind === 'video' ? 'видео' : 'изображения'} (${formatFileSize(file.size)})...`;
  }

  try {
    const content = document.getElementById('message-input')?.value.trim() || '';

    if (kind === 'image') {
      await chat.uploadImage(state.currentRoomId, file, content);
    } else {
      await chat.uploadVideo(state.currentRoomId, file, content);
    }

    // Очищаем поле ввода (если был текст-подпись)
    const input = document.getElementById('message-input');
    if (input) {
      input.value = '';
      input.style.height = 'auto';
    }

    // Сообщение придёт через WebSocket — не добавляем локально
  } catch (e) {
    toast(e.message || 'Не удалось загрузить файл', 'error');
  } finally {
    progressEl?.classList.add('d-none');
  }
}

function bindDragAndDrop() {
  const container = document.getElementById('messages-container');
  if (!container) return;

  let dragCounter = 0;

  container.addEventListener('dragenter', (e) => {
    e.preventDefault();
    dragCounter++;
    container.classList.add('drag-over');
  });

  container.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dragCounter--;
    if (dragCounter <= 0) {
      dragCounter = 0;
      container.classList.remove('drag-over');
    }
  });

  container.addEventListener('dragover', (e) => {
    console.log('[dragover] target:', e.target.tagName, e.target.className);
    e.preventDefault();
  });

  container.addEventListener('drop', (e) => {
    e.preventDefault();
    dragCounter = 0;
    container.classList.remove('drag-over');

    const files = Array.from(e.dataTransfer.files);
    if (!files.length) return;

    if (!state.currentRoomId) {
      toast('Сначала выберите комнату', 'error');
      return;
    }

    // Загружаем по одному (можно расширить до batch)
    for (const file of files) {
      handleFileUpload(file);
    }
  });
}
