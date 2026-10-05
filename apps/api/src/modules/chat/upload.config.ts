import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { randomUUID } from 'crypto';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

// Папки для вложений чата
const CHAT_DIR = join(process.cwd(), 'uploads', 'chat');
const VIDEO_DIR = join(CHAT_DIR, 'video');
const PREVIEW_DIR = join(CHAT_DIR, 'previews');

// Создаём при загрузке модуля
for (const dir of [CHAT_DIR, VIDEO_DIR, PREVIEW_DIR]) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

// Разрешённые MIME-типы для изображений
const IMAGE_MIME = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

// Разрешённые MIME-типы для видео
const VIDEO_MIME = [
  'video/mp4',
  'video/webm',
  'video/quicktime',     // .mov
  'video/x-msvideo',     // .avi
  'video/x-matroska',    // .mkv
  'video/x-m4v',         // .m4v
  'video/x-ms-wmv',      // .wmv
  'video/x-flv',         // .flv
  'video/mpeg',          // .mpeg
  'video/ogg',           // .ogv
];

const IMAGE_MAX_SIZE = 5 * 1024 * 1024;    // 5 МБ
const VIDEO_MAX_SIZE = 100 * 1024 * 1024;  // 100 МБ

// ============================================================
// Изображения (для чата)
// ============================================================

export const chatImageMulterOptions: MulterOptions = {
  storage: diskStorage({
    destination: CHAT_DIR,
    filename: (_req, file, cb) => {
      const ext = extname(file.originalname).toLowerCase();
      const filename = `img-${randomUUID()}${ext}`;
      cb(null, filename);
    },
  }),
  limits: {
    fileSize: IMAGE_MAX_SIZE,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!IMAGE_MIME.includes(file.mimetype)) {
      return cb(
        new BadRequestException(
          `Недопустимый формат изображения. Разрешены: ${IMAGE_MIME.join(', ')}`,
        ),
        false,
      );
    }
    cb(null, true);
  },
};

// ============================================================
// Видео
// ============================================================

export const chatVideoMulterOptions: MulterOptions = {
  storage: diskStorage({
    destination: VIDEO_DIR,
    filename: (_req, file, cb) => {
      const ext = extname(file.originalname).toLowerCase();
      const filename = `vid-${randomUUID()}${ext}`;
      cb(null, filename);
    },
  }),
  limits: {
    fileSize: VIDEO_MAX_SIZE,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    // Проверяем по MIME — принимаем все видео
    if (!VIDEO_MIME.includes(file.mimetype)) {
      // Fallback: проверяем по расширению, если MIME неизвестен
      const ext = extname(file.originalname).toLowerCase();
      const videoExts = ['.mp4', '.webm', '.mov', '.avi', '.mkv', '.m4v', '.wmv', '.flv', '.mpeg', '.mpg', '.ogv'];
      if (!videoExts.includes(ext)) {
        return cb(
          new BadRequestException(
            `Недопустимый формат видео. Разрешены все популярные видеоформаты.`,
          ),
          false,
        );
      }
    }
    cb(null, true);
  },
};

// ============================================================
// Определение типа загруженного файла
// ============================================================

export type AttachmentType = 'IMAGE' | 'VIDEO';

export function detectAttachmentType(mimetype: string): AttachmentType {
  if (mimetype.startsWith('image/')) return 'IMAGE';
  if (mimetype.startsWith('video/')) return 'VIDEO';
  // По умолчанию — IMAGE (для неизвестных MIME, но разрешённых по расширению)
  return 'IMAGE';
}

// ============================================================
// Пути
// ============================================================

export const CHAT_UPLOAD_PATHS = {
  base: CHAT_DIR,
  video: VIDEO_DIR,
  previews: PREVIEW_DIR,
};