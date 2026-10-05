import sharp from 'sharp';
import * as path from 'path';
import * as fs from 'fs/promises';

export interface AvatarFilenames {
  small: string;
  large: string;
}

/**
 * Обрабатывает загруженный аватар: создаёт 2 размера — 64x64 и 256x256.
 * Исходный файл удаляется после обработки.
 *
 * @param inputPath — путь к загруженному файлу
 * @param outputDir — папка для сохранения результата
 * @param baseName — базовое имя (без расширения). Обычно UUID.
 * @returns имена созданных файлов (small, large)
 */
export async function processAvatar(
  inputPath: string,
  outputDir: string,
  baseName: string,
): Promise<AvatarFilenames> {
  const smallName = `${baseName}-64.webp`;
  const largeName = `${baseName}-256.webp`;

  const smallPath = path.join(outputDir, smallName);
  const largePath = path.join(outputDir, largeName);

  try {
    // Маленький — 64x64
    await sharp(inputPath)
      .resize(64, 64, { fit: 'cover', position: 'center' })
      .webp({ quality: 85 })
      .toFile(smallPath);

    // Большой — 256x256
    await sharp(inputPath)
      .resize(256, 256, { fit: 'cover', position: 'center' })
      .webp({ quality: 90 })
      .toFile(largePath);
  } catch (e) {
    // Если один файл создался, а второй упал — удаляем то, что успели
    await fs.unlink(smallPath).catch(() => {});
    await fs.unlink(largePath).catch(() => {});
    throw new Error(
      `Не удалось обработать изображение: ${e instanceof Error ? e.message : e}`,
    );
  } finally {
    // Удаляем исходник
    await fs.unlink(inputPath).catch(() => {});
  }

  return { small: smallName, large: largeName };
}

/**
 * Удаляет файлы аватара с диска.
 */
export async function deleteAvatarFiles(
  outputDir: string,
  files: { small?: string | null; large?: string | null },
): Promise<void> {
  if (files.small) {
    await fs.unlink(path.join(outputDir, files.small)).catch(() => {});
  }
  if (files.large) {
    await fs.unlink(path.join(outputDir, files.large)).catch(() => {});
  }
}
