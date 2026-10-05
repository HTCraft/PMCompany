import { BadRequestException } from '@nestjs/common';
import { diskStorage } from 'multer';
import { extname, join } from 'path';
import { existsSync, mkdirSync } from 'fs';
import { randomUUID } from 'crypto';
import type { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';

const AVATAR_DIR = join(process.cwd(), 'uploads', 'avatars');

if (!existsSync(AVATAR_DIR)) {
  mkdirSync(AVATAR_DIR, { recursive: true });
}

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 2 * 1024 * 1024; // 2 МБ

export const avatarMulterOptions: MulterOptions = {
  storage: diskStorage({
    destination: AVATAR_DIR,
    filename: (_req, file, cb) => {
      const ext = extname(file.originalname).toLowerCase();
      const filename = `tmp-${randomUUID()}${ext}`;
      cb(null, filename);
    },
  }),
  limits: {
    fileSize: MAX_SIZE,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      return cb(
        new BadRequestException(
          `Недопустимый формат. Разрешены: JPG, PNG, WebP`,
        ),
        false,
      );
    }
    cb(null, true);
  },
};

export const AVATAR_DIR_PATH = AVATAR_DIR;