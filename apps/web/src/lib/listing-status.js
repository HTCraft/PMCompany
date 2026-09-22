/**
 * Человекочитаемые названия статусов и Bootstrap-классы для бейджей.
 */
export const LISTING_STATUS = {
  DRAFT: {
    label: 'Черновик',
    badge: 'text-bg-secondary',
    description: 'Объявление видно только вам',
  },
  PENDING: {
    label: 'На проверке',
    badge: 'text-bg-warning',
    description: 'Объявление ожидает проверки модератором',
  },
  PUBLISHED: {
    label: 'Опубликовано',
    badge: 'text-bg-success',
    description: 'Объявление видно всем',
  },
  REJECTED: {
    label: 'Отклонено',
    badge: 'text-bg-danger',
    description: 'Модератор отклонил объявление',
  },
  SOLD: {
    label: 'Продано',
    badge: 'text-bg-info',
    description: 'Объявление помечено как проданное',
  },
  ARCHIVED: {
    label: 'В архиве',
    badge: 'text-bg-dark',
    description: 'Объявление в архиве',
  },
};

export function statusLabel(status) {
  return LISTING_STATUS[status]?.label ?? status;
}

export function statusBadgeClass(status) {
  return LISTING_STATUS[status]?.badge ?? 'text-bg-light';
}