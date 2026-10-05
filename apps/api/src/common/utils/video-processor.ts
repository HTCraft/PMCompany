import { promisify } from 'util';
import { exec as execCb } from 'child_process';
import * as path from 'path';
import * as fs from 'fs/promises';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import ffmpeg from 'fluent-ffmpeg';

const exec = promisify(execCb);


if (ffmpegPath) {
  ffmpeg.setFfmpegPath(ffmpegPath);
}
if (ffprobeStatic?.path) {
  ffmpeg.setFfprobePath(ffprobeStatic.path);
}

export interface VideoMetadata {
  duration: number;    // в секундах
  width: number;
  height: number;
  previewFilename: string;  // имя сгенерированного превью
}

const MAX_DURATION_SEC = 5 * 60; // 5 минут

/**
 * Извлекает метаданные видео и генерирует превью (первый кадр на 1 секунде).
 *
 * @param videoPath — полный путь к видеофайлу
 * @param previewPath — полный путь, куда сохранить превью (.jpg)
 * @param previewFilename — короткое имя превью (для сохранения в БД)
 * @returns метаданные видео
 * @throws Error, если видео длиннее 5 минут или ffmpeg упал
 */
export async function processVideo(
  videoPath: string,
  previewPath: string,
  previewFilename: string,
): Promise<VideoMetadata> {
  if (!ffmpegPath) {
    throw new Error('ffmpeg не найден. Проверьте установку ffmpeg-static');
  }

  // 1. Получаем метаданные
  const metadata = await getVideoMetadata(videoPath);

  if (metadata.duration > MAX_DURATION_SEC) {
    // Удаляем файл — слишком длинный
    await fs.unlink(videoPath).catch(() => {});
    throw new Error(
      `Видео слишком длинное: ${Math.round(metadata.duration)} сек. Максимум — 5 минут.`,
    );
  }

  // 2. Генерируем превью — кадр на 1 секунде (или в начале, если видео короче)
  const previewTime = Math.min(1, metadata.duration / 2);

  await generatePreview(videoPath, previewPath, previewTime);

  return {
    duration: metadata.duration,
    width: metadata.width,
    height: metadata.height,
    previewFilename,
  };
}

/**
 * Получает метаданные видео через ffprobe (входит в ffmpeg-static).
 */
async function getVideoMetadata(
  videoPath: string,
): Promise<{ duration: number; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    ffmpeg.ffprobe(videoPath, (err, data) => {
      if (err) {
        reject(new Error(`Не удалось прочитать метаданные видео: ${err.message}`));
        return;
      }

      const videoStream = data.streams.find((s) => s.codec_type === 'video');
      if (!videoStream) {
        reject(new Error('В файле нет видеодорожки'));
        return;
      }

      const duration = data.format.duration ?? 0;

      resolve({
        duration,
        width: videoStream.width ?? 0,
        height: videoStream.height ?? 0,
      });
    });
  });
}

/**
 * Генерирует превью — один кадр из видео, масштабированный до 480px по ширине.
 */
async function generatePreview(
  videoPath: string,
  previewPath: string,
  timeSec: number,
): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .seekInput(timeSec)
      .frames(1)
      .outputOptions(['-vf', 'scale=480:-2'])
      .output(previewPath)
      .on('end', () => resolve())
      .on('error', (err) =>
        reject(new Error(`Не удалось создать превью: ${err.message}`)),
      )
      .run();
  });
}
