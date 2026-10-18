import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdUser } from './ad.types';

@Injectable()
export class AdService {
  private readonly logger = new Logger(AdService.name);

  constructor(private readonly config: ConfigService) {}

  /**
   * Проверяет логин/пароль в Active Directory.
   *
   * Пока — заглушка. Когда появится реальный AD — заменяем тело
   * (или добавляем ветку AD_MODE === 'real') на ldapts / passport-ldapauth.
   *
   * Возвращает AdUser при успехе, null при неверном пароле.
   * Бросает ServiceUnavailableException, если AD отключён.
   */
  async authenticate(username: string, password: string): Promise<AdUser | null> {
    const mode = this.config.get<string>('ad.mode') ?? 'mock';

    if (mode === 'disabled') {
      throw new ServiceUnavailableException('AD временно недоступен');
    }

    if (mode === 'mock') {
      return this.authenticateMock(username, password);
    }

    // mode === 'real' — здесь будет реальная проверка через ldapts.
    // Пока не реализовано — ведём себя как «disabled».
    this.logger.warn(
      `AD_MODE=real, но интеграция не реализована. Отказываем пользователю ${username}.`,
    );
    throw new ServiceUnavailableException(
      'AD ещё не настроен. Используйте AD_MODE=mock.',
    );
  }

  // ============================================================
  // Mock
  // ============================================================

  private authenticateMock(username: string, password: string): AdUser | null {
    const allowed = (this.config.get<string>('ad.mockUsers') ?? '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const mockPassword = this.config.get<string>('ad.mockPassword') ?? 'test123';

    const u = username.trim().toLowerCase();

    if (!allowed.includes(u)) {
      this.logger.warn(`[mock] Пользователь ${u} не в списке AD_MOCK_USERS`);
      return null;
    }
    if (password !== mockPassword) {
      this.logger.warn(`[mock] Неверный пароль для ${u}`);
      return null;
    }

    const [firstName, lastName] = this.splitName(u);

    return {
      username: u,
      email: `${u}@company.local`,
      firstName,
      lastName,
      displayName: `${firstName} ${lastName}`.trim(),
      groups: [],
    };
  }

  /**
   * Грубая эвристика: ivanov → Иван Иванов (можно переопределить через
   * отдельный конфиг, если надо).
   */
  private splitName(username: string): [string, string] {
    if (/^[a-z]+$/i.test(username) && username.length > 2) {
      const cap = username.charAt(0).toUpperCase() + username.slice(1);
      return [cap, cap];
    }
    return [username, ''];
  }
}