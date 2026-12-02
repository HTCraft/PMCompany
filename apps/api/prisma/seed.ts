import { PrismaClient, GroupMemberRole } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

// ============================================================
// Права
// ============================================================
const PERMISSIONS: Array<{ name: string; displayName: string }> = [
  // RBAC
  { name: 'rbac.role.view', displayName: 'Просмотр ролей' },
  { name: 'rbac.role.create', displayName: 'Создание ролей' },
  { name: 'rbac.role.update', displayName: 'Редактирование ролей' },
  { name: 'rbac.role.delete', displayName: 'Удаление ролей' },
  { name: 'rbac.permission.view', displayName: 'Просмотр прав' },
  { name: 'rbac.permission.create', displayName: 'Создание прав' },
  { name: 'rbac.permission.update', displayName: 'Редактирование прав' },
  { name: 'rbac.permission.delete', displayName: 'Удаление прав' },
  { name: 'rbac.group.view', displayName: 'Просмотр групп' },
  { name: 'rbac.group.create', displayName: 'Создание групп' },
  { name: 'rbac.group.update', displayName: 'Редактирование групп' },
  { name: 'rbac.group.delete', displayName: 'Удаление групп' },
  {
    name: 'rbac.group.member.manage',
    displayName: 'Управление участниками групп',
  },
  {
    name: 'rbac.user.role.manage',
    displayName: 'Назначение ролей пользователям',
  },

  // Users
  { name: 'users.view', displayName: 'Просмотр пользователей' },
  { name: 'users.create', displayName: 'Создание пользователей' },
  { name: 'users.update', displayName: 'Редактирование пользователей' },
  { name: 'users.delete', displayName: 'Удаление пользователей' },

  // Pages
  { name: 'pages.view', displayName: 'Просмотр страниц' },
  { name: 'pages.create', displayName: 'Создание страниц' },
  { name: 'pages.update', displayName: 'Редактирование страниц' },
  { name: 'pages.delete', displayName: 'Удаление страниц' },

  // Classifieds
  { name: 'classifieds.view', displayName: 'Просмотр объявлений' },
  { name: 'classifieds.create', displayName: 'Создание объявлений' },
  {
    name: 'classifieds.update.own',
    displayName: 'Редактирование своих объявлений',
  },
  {
    name: 'classifieds.update.any',
    displayName: 'Редактирование любых объявлений',
  },
  {
    name: 'classifieds.delete.own',
    displayName: 'Удаление своих объявлений',
  },
  {
    name: 'classifieds.delete.any',
    displayName: 'Удаление любых объявлений',
  },
  { name: 'classifieds.moderate', displayName: 'Модерация объявлений' },

  // Forum
  { name: 'forum.view', displayName: 'Просмотр форума' },
  { name: 'forum.topic.create', displayName: 'Создание тем' },
  {
    name: 'forum.topic.update.own',
    displayName: 'Редактирование своих тем',
  },
  {
    name: 'forum.topic.update.any',
    displayName: 'Редактирование любых тем',
  },
  { name: 'forum.topic.delete.own', displayName: 'Удаление своих тем' },
  { name: 'forum.topic.delete.any', displayName: 'Удаление любых тем' },
  { name: 'forum.post.create', displayName: 'Создание постов' },
  {
    name: 'forum.post.update.own',
    displayName: 'Редактирование своих постов',
  },
  {
    name: 'forum.post.update.any',
    displayName: 'Редактирование любых постов',
  },
  { name: 'forum.post.delete.own', displayName: 'Удаление своих постов' },
  { name: 'forum.post.delete.any', displayName: 'Удаление любых постов' },
  { name: 'forum.moderate', displayName: 'Модерация форума' },

  // Chat
  { name: 'chat.view', displayName: 'Просмотр чата' },
  { name: 'chat.message.create', displayName: 'Отправка сообщений' },
  {
    name: 'chat.message.delete.own',
    displayName: 'Удаление своих сообщений',
  },
  {
    name: 'chat.message.delete.any',
    displayName: 'Удаление любых сообщений',
  },
  { name: 'chat.room.manage', displayName: 'Управление комнатами' },
  { name: 'chat.moderate', displayName: 'Модерация чата' },
  // Organizations
  { name: 'organizations.view', displayName: 'Просмотр организационной структуры' },
  { name: 'organizations.create', displayName: 'Создание подразделений' },
  { name: 'organizations.update', displayName: 'Редактирование подразделений' },
  { name: 'organizations.delete', displayName: 'Удаление подразделений' },
  { name: 'organizations.move', displayName: 'Перемещение подразделений' },
  {
    name: 'organizations.member.manage',
    displayName: 'Управление составом подразделений',
  },
  {
    name: 'organizations.types.manage',
    displayName: 'Управление типами подразделений',
  },
  {
    name: 'organizations.roles.manage',
    displayName: 'Управление ролями в подразделениях',
  },
    // Tickets
  { name: 'tickets.view.own', displayName: 'Просмотр своих заявок' },
  { name: 'tickets.create', displayName: 'Создание заявок' },
  { name: 'tickets.comment.own', displayName: 'Комментирование своих заявок' },
  { name: 'tickets.view.all', displayName: 'Просмотр всех заявок' },
  { name: 'tickets.assign', displayName: 'Назначение заявок' },
  { name: 'tickets.update.status', displayName: 'Смена статуса заявок' },
  {
    name: 'tickets.comment.internal',
    displayName: 'Внутренние комментарии к заявкам',
  },
  { name: 'tickets.close', displayName: 'Закрытие заявок' },
  {
    name: 'tickets.categories.manage',
    displayName: 'Управление категориями заявок',
  },
  {
    name: 'tickets.priorities.manage',
    displayName: 'Управление приоритетами заявок',
  },
  {
    name: 'tickets.statuses.manage',
    displayName: 'Управление статусами заявок',
  },

  // Video
  { name: 'video.view',         displayName: 'Просмотр видеоконференций' },
  { name: 'video.room.manage',  displayName: 'Управление комнатами видеоконференций' },
  { name: 'video.moderate',     displayName: 'Модерация видеоконференций' },

  // Tasks (Трекер задач)
  { name: 'tasks.view', displayName: 'Просмотр задач' },
  { name: 'tasks.create', displayName: 'Создание задач' },
  { name: 'tasks.update.own', displayName: 'Редактирование своих задач' },
  { name: 'tasks.update.any', displayName: 'Редактирование любых задач' },
  { name: 'tasks.delete.own', displayName: 'Удаление своих задач' },
  { name: 'tasks.delete.any', displayName: 'Удаление любых задач' },
  { name: 'tasks.moderate', displayName: 'Модерация задач' },
];

// ============================================================
// Роли и их права
// ============================================================
const ROLES: Array<{
  name: string;
  displayName: string;
  description: string;
  isSystem: boolean;
  permissions: string[];
}> = [
  {
    name: 'admin',
    displayName: 'Администратор',
    description: 'Полный доступ ко всем разделам',
    isSystem: true,
    permissions: PERMISSIONS.map((p) => p.name),
  },
  {
    name: 'moderator',
    displayName: 'Модератор',
    description: 'Модерация контента',
    isSystem: true,
    permissions: [
      'users.view',
      'classifieds.view',
      'classifieds.moderate',
      'classifieds.delete.any',
      'forum.view',
      'forum.moderate',
      'forum.topic.delete.any',
      'forum.post.delete.any',
      'chat.view',
      'chat.moderate',
      'chat.message.delete.any',
      'video.view',
      'video.moderate',
    ],
  },
    {
    name: 'hr',
    displayName: 'HR-менеджер',
    description: 'Управление пользователями и назначение на подразделения',
    isSystem: true,
    permissions: [
      'organizations.view',
      'organizations.member.manage',
      'users.view',
      'users.update',
      'video.view',
    ],
  },
    {
    name: 'support',
    displayName: 'Служба поддержки',
    description: 'Обработка заявок пользователей',
    isSystem: true,
    permissions: [
      'tickets.view.own',
      'tickets.create',
      'tickets.comment.own',
      'tickets.view.all',
      'tickets.assign',
      'tickets.update.status',
      'tickets.comment.internal',
      'tickets.close',
      'video.view',
    ],
  },
      {
    name: 'reader',
    displayName: 'Проверка интерфейса',
    description: 'Тестирование сайта',
    isSystem: true,
    permissions: [
      'rbac.role.view',
      'rbac.permission.view',
      'rbac.group.view',
      'users.view',
      'pages.view',
      'classifieds.view',
      'forum.view',
      'chat.view',
      'organizations.view',
      'tickets.view.own',
      'tickets.view.all',
      'video.view',
      'tasks.view',
    ],
  },
  {
    name: 'user',
    displayName: 'Пользователь',
    description: 'Базовые права зарегистрированного пользователя',
    isSystem: true,
    permissions: [
      'classifieds.view',
      'classifieds.create',
      'classifieds.update.own',
      'classifieds.delete.own',
      'forum.view',
      'forum.topic.create',
      'forum.topic.update.own',
      'forum.topic.delete.own',
      'forum.post.create',
      'forum.post.update.own',
      'forum.post.delete.own',
      'chat.view',
      'chat.message.create',
      'chat.message.delete.own',
      'tickets.view.own',
      'tickets.create',
      'tickets.comment.own',
      'video.view',
    ],
  },
];

// ============================================================
// Группы
// ============================================================
const GROUPS: Array<{
  name: string;
  displayName: string;
  description: string;
  isSystem: boolean;
}> = [
  {
    name: 'everyone',
    displayName: 'Все пользователи',
    description: 'Системная группа, в которую входят все',
    isSystem: true,
  },
];

// ============================================================
// Основная функция seed
// ============================================================
async function main() {
  console.log('Начинаю seeding...');

  // 1. Права
  for (const p of PERMISSIONS) {
    await prisma.permission.upsert({
      where: { name: p.name },
      create: p,
      update: { displayName: p.displayName },
    });
  }
  console.log(`Права: ${PERMISSIONS.length}`);

  // 2. Роли и их права
  for (const r of ROLES) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      create: {
        name: r.name,
        displayName: r.displayName,
        description: r.description,
        isSystem: r.isSystem,
      },
      update: {
        displayName: r.displayName,
        description: r.description,
      },
    });

    const permissions = await prisma.permission.findMany({
      where: { name: { in: r.permissions } },
    });

    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: permissions.map((p) => ({
        roleId: role.id,
        permissionId: p.id,
      })),
    });
  }
  console.log(`Роли: ${ROLES.length}`);

// 3. Группы
  for (const g of GROUPS) {
    await prisma.group.upsert({
      where: { name: g.name },
      create: g,
      update: {
        displayName: g.displayName,
        description: g.description,
      },
    });
  }
  console.log(`Группы: ${GROUPS.length}`);

// 4. Первый администратор
  const adminEmail = process.env.ADMIN_EMAIL ?? 'admin@example.com';
  const adminPassword = process.env.ADMIN_PASSWORD ?? 'ChangeMe123!';

  const existingAdmin = await prisma.user.findUnique({
    where: { email: adminEmail },
  });

    let adminId: string;

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(adminPassword, 10);
    const admin = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash,
        firstName: 'Администратор',
      },
    });
    adminId = admin.id;

    // роль admin
    const adminRole = await prisma.role.findUnique({ where: { name: 'admin' } });
    if (adminRole) {
      await prisma.userRole.create({
        data: { userId: admin.id, roleId: adminRole.id },
      });
    }

    // группа everyone
    const everyoneGroup = await prisma.group.findUnique({
      where: { name: 'everyone' },
    });
    if (everyoneGroup) {
      await prisma.groupMember.create({
        data: {
          userId: admin.id,
          groupId: everyoneGroup.id,
          role: GroupMemberRole.OWNER,
        },
      });
    }

    console.log(`Администратор создан: ${adminEmail}`);
    //console.log(`Пароль: ${adminPassword} (смените после первого входа!)`);
  } else {
    adminId = existingAdmin.id;
    console.log(`Администратор уже существует: ${adminEmail}`);
  }

  // Демо-аккаунты (HR, SUPPORT, READER) — только для тестовых стендов: SEED_DEMO=true
  if (process.env.SEED_DEMO === 'true') {
  // ============================================================
  // 4.1 HR-аккаунт
  // ============================================================
  const hrEmail = 'hr@example.com';
  const hrPassword = 'ChangeMe123!';

  const existingHr = await prisma.user.findUnique({
    where: { email: hrEmail },
  });

  if (!existingHr) {
    const passwordHash = await bcrypt.hash(hrPassword, 10);

    const hrUser = await prisma.user.create({
      data: {
        email: hrEmail,
        passwordHash,
        firstName: 'HR Менеджер',
      },
    });

    // Назначаем роль hr
    const hrRole = await prisma.role.findUnique({ where: { name: 'hr' } });
    if (hrRole) {
      await prisma.userRole.create({
        data: { userId: hrUser.id, roleId: hrRole.id },
      });
    }

    // Дополнительно назначаем базовую роль user
    const userRoleForHr = await prisma.role.findUnique({
      where: { name: 'user' },
    });
    if (userRoleForHr) {
      await prisma.userRole.create({
        data: { userId: hrUser.id, roleId: userRoleForHr.id },
      });
    }

    // Добавляем в группу everyone
    const everyoneGroup = await prisma.group.findUnique({
      where: { name: 'everyone' },
    });
    if (everyoneGroup) {
      await prisma.groupMember.create({
        data: {
          userId: hrUser.id,
          groupId: everyoneGroup.id,
          role: GroupMemberRole.MEMBER,
        },
      });
    }

    console.log(`HR-аккаунт создан: ${hrEmail}`);
    //console.log(`Пароль: ${hrPassword}`);
  } else {
    console.log(`HR-аккаунт уже существует: ${hrEmail}`);
  }

  // ============================================================
  // 4.2 SUPPORT-аккаунт
  // ============================================================
  const supportEmail = 'support@example.com';
  const supportPassword = 'ChangeMe123!';

  const existingSupport = await prisma.user.findUnique({
    where: { email: supportEmail },
  });

  if (!existingSupport) {
    const passwordHash = await bcrypt.hash(supportPassword, 10);

    const supportUser = await prisma.user.create({
      data: {
        email: supportEmail,
        passwordHash,
        firstName: 'Служба поддержки',
      },
    });

    // Назначаем роль support
    const supportRole = await prisma.role.findUnique({
      where: { name: 'support' },
    });
    if (supportRole) {
      await prisma.userRole.create({
        data: { userId: supportUser.id, roleId: supportRole.id },
      });
    }

    // Дополнительно назначаем базовую роль user
    const userRoleForSupport = await prisma.role.findUnique({
      where: { name: 'user' },
    });
    if (userRoleForSupport) {
      await prisma.userRole.create({
        data: { userId: supportUser.id, roleId: userRoleForSupport.id },
      });
    }

    // Добавляем в группу everyone
    const everyoneGroup = await prisma.group.findUnique({
      where: { name: 'everyone' },
    });
    if (everyoneGroup) {
      await prisma.groupMember.create({
        data: {
          userId: supportUser.id,
          groupId: everyoneGroup.id,
          role: GroupMemberRole.MEMBER,
        },
      });
    }

    console.log(`SUPPORT-аккаунт создан: ${supportEmail}`);
    //console.log(`Пароль: ${supportPassword}`);
  } else {
    console.log(`SUPPORT-аккаунт уже существует: ${supportEmail}`);
  }

  // ============================================================
  // 4.3 READER-аккаунт
  // ============================================================
  const readerEmail = 'reader@example.com';
  const readerPassword = 'ChangeMe123!';

  const existingReader = await prisma.user.findUnique({
    where: { email: readerEmail },
  });

  if (!existingReader) {
    const passwordHash = await bcrypt.hash(readerPassword, 10);

    const readerUser = await prisma.user.create({
      data: {
        email: readerEmail,
        passwordHash,
        firstName: 'Тестирование интерфейса',
      },
    });

    // Назначаем роль reader
    const readerRole = await prisma.role.findUnique({
      where: { name: 'reader' },
    });
    if (readerRole) {
      await prisma.userRole.create({
        data: { userId: readerUser.id, roleId: readerRole.id },
      });
    }

    // Дополнительно назначаем базовую роль user
    const userRoleForReader = await prisma.role.findUnique({
      where: { name: 'user' },
    });
    if (userRoleForReader) {
      await prisma.userRole.create({
        data: { userId: readerUser.id, roleId: userRoleForReader.id },
      });
    }

    // Добавляем в группу everyone
    const everyoneGroup = await prisma.group.findUnique({
      where: { name: 'everyone' },
    });
    if (everyoneGroup) {
      await prisma.groupMember.create({
        data: {
          userId: readerUser.id,
          groupId: everyoneGroup.id,
          role: GroupMemberRole.MEMBER,
        },
      });
    }

    console.log(`reader-аккаунт создан: ${readerEmail}`);
    //console.log(`Пароль: ${readerPassword}`);
  } else {
    console.log(`reader-аккаунт уже существует: ${readerEmail}`);
  }
  }

// 5. Стартовые категории форума
  const FORUM_CATEGORIES = [
    {
      slug: 'general',
      title: 'Общее',
      description: 'Общие обсуждения, не попавшие в другие разделы',
      position: 10,
    },
    {
      slug: 'help',
      title: 'Помощь',
      description: 'Вопросы и ответы по работе с проектом',
      position: 20,
    },
    {
      slug: 'news',
      title: 'Новости проекта',
      description: 'Анонсы и обновления',
      position: 30,
    },
  ];

  for (const cat of FORUM_CATEGORIES) {
    await prisma.forumCategory.upsert({
      where: { slug: cat.slug },
      create: cat,
      update: {
        title: cat.title,
        description: cat.description,
        position: cat.position,
      },
    });
  }
  console.log(`Категорий форума: ${FORUM_CATEGORIES.length}`);

  // 8. Типы подразделений
  const UNIT_TYPES = [
    { name: 'company', displayName: 'Компания', defaultLevel: 0, position: 10, isSystem: true },
    { name: 'department', displayName: 'Департамент', defaultLevel: 1, position: 20, isSystem: true },
    { name: 'division', displayName: 'Подразделение', defaultLevel: 2, position: 30, isSystem: true },
    { name: 'departmental', displayName: 'Отдел', defaultLevel: 3, position: 40, isSystem: true },
    { name: 'team', displayName: 'Группа', defaultLevel: 4, position: 50, isSystem: true },
    { name: 'other', displayName: 'Другое', defaultLevel: null, position: 100, isSystem: true },
  ];

  for (const t of UNIT_TYPES) {
    await prisma.organizationUnitType.upsert({
      where: { name: t.name },
      create: t,
      update: {
        displayName: t.displayName,
        defaultLevel: t.defaultLevel,
        position: t.position,
      },
    });
  }
  console.log(`Типов подразделений: ${UNIT_TYPES.length}`);

   // 6. Категории доски объявлений
  const LISTING_CATEGORIES = [
    {
      slug: 'realty',
      title: 'Недвижимость',
      description: 'Квартиры, дома, коммерческая недвижимость',
      position: 10,
    },
    {
      slug: 'transport',
      title: 'Транспорт',
      description: 'Автомобили, мотоциклы, запчасти',
      position: 20,
    },
    {
      slug: 'electronics',
      title: 'Электроника',
      description: 'Компьютеры, телефоны, бытовая техника',
      position: 30,
    },
    {
      slug: 'services',
      title: 'Услуги',
      description: 'Ремонт, обучение, консультации',
      position: 40,
    },
    {
      slug: 'jobs',
      title: 'Работа',
      description: 'Вакансии и резюме',
      position: 50,
    },
  ];

  for (const cat of LISTING_CATEGORIES) {
    await prisma.listingCategory.upsert({
      where: { slug: cat.slug },
      create: cat,
      update: {
        title: cat.title,
        description: cat.description,
        position: cat.position,
      },
    });
  }
  console.log(`Категорий объявлений: ${LISTING_CATEGORIES.length}`);

    // 7. Системные комнаты чата
  // Общая комната — доступна всем
  const generalRoom = await prisma.chatRoom.upsert({
    where: { name: 'general' },
    create: {
      name: 'general',
      displayName: 'Общий чат',
      description: 'Общая комната для всех пользователей',
      type: 'GROUP',
      isSystem: true,
      isActive: true,
    },
    update: {
      displayName: 'Общий чат',
      description: 'Общая комната для всех пользователей',
    },
  });

  // Комната для группы "everyone"
  const everyoneGroup = await prisma.group.findUnique({
    where: { name: 'everyone' },
  });

  if (everyoneGroup) {
    await prisma.chatRoom.upsert({
      where: { name: 'everyone' },
      create: {
        name: 'everyone',
        displayName: 'Все пользователи',
        description: 'Комната системной группы «Все пользователи»',
        type: 'GROUP',
        isSystem: true,
        isActive: true,
        groupId: everyoneGroup.id,
      },
      update: {
        displayName: 'Все пользователи',
        groupId: everyoneGroup.id,
      },
    });
  }

  // Комнаты для остальных существующих групп (если есть)
  const groups = await prisma.group.findMany({
    where: { name: { not: 'everyone' } },
  });

  for (const group of groups) {
    await prisma.chatRoom.upsert({
      where: { name: `group-${group.name}` },
      create: {
        name: `group-${group.name}`,
        displayName: group.displayName,
        description: group.description,
        type: 'GROUP',
        isSystem: true,
        isActive: true,
        groupId: group.id,
      },
      update: {
        displayName: group.displayName,
        groupId: group.id,
      },
    });
  }

  console.log(`Системных комнат чата: ${1 + (everyoneGroup ? 1 : 0) + groups.length}`);


  // Добавляем админа во все системные комнаты (выполняется ВСЕГДА)
  const systemRooms = await prisma.chatRoom.findMany({
    where: { isSystem: true },
  });

  for (const room of systemRooms) {
    await prisma.chatRoomMember.upsert({
      where: { roomId_userId: { roomId: room.id, userId: adminId } },
      create: {
        roomId: room.id,
        userId: adminId,
        role: 'OWNER',
      },
      update: {},
    });
  }
  console.log(`Администратор добавлен в ${systemRooms.length} системных комнат`);

// 9. Роли в подразделениях
  const MEMBER_ROLES = [
    { name: 'member', displayName: 'Сотрудник', position: 10, isSystem: true },
    { name: 'manager', displayName: 'Руководитель', position: 20, isSystem: true },
    { name: 'deputy', displayName: 'Заместитель', position: 30, isSystem: true },
    { name: 'admin', displayName: 'Администратор', position: 40, isSystem: true },
  ];

  for (const r of MEMBER_ROLES) {
    await prisma.organizationMemberRole.upsert({
      where: { name: r.name },
      create: r,
      update: {
        displayName: r.displayName,
        position: r.position,
      },
    });
  }
  console.log(`Ролей в подразделениях: ${MEMBER_ROLES.length}`);

// 10. Категории заявок
  const TICKET_CATEGORIES = [
    {
      name: 'hardware',
      displayName: 'Оборудование',
      description: 'Компьютеры, принтеры, периферия',
      position: 10,
    },
    {
      name: 'software',
      displayName: 'Программное обеспечение',
      description: 'Установка, настройка, ошибки в программах',
      position: 20,
    },
    {
      name: 'network',
      displayName: 'Сеть и связь',
      description: 'Интернет, VPN, корпоративная сеть',
      position: 30,
    },
    {
      name: 'access',
      displayName: 'Доступы и учётные записи',
      description: 'Пароли, права доступа, учётные записи',
      position: 40,
    },
    {
      name: 'other',
      displayName: 'Прочее',
      description: 'Вопросы, не попавшие в другие категории',
      position: 100,
    },
  ];

  for (const c of TICKET_CATEGORIES) {
    await prisma.ticketCategory.upsert({
      where: { name: c.name },
      create: { ...c, isSystem: true },
      update: {
        displayName: c.displayName,
        description: c.description,
        position: c.position,
      },
    });
  }
  console.log(`Категорий заявок: ${TICKET_CATEGORIES.length}`);

// 11. Приоритеты заявок (со SLA)
  const TICKET_PRIORITIES = [
    {
      name: 'critical',
      displayName: 'Критический',
      description: 'Полная остановка работы, требуется срочно',
      responseHours: 1,
      resolutionHours: 4,
      color: '#dc3545',
      position: 10,
    },
    {
      name: 'high',
      displayName: 'Высокий',
      description: 'Серьёзная проблема, мешает работе',
      responseHours: 4,
      resolutionHours: 24,
      color: '#fd7e14',
      position: 20,
    },
    {
      name: 'medium',
      displayName: 'Средний',
      description: 'Стандартная проблема',
      responseHours: 8,
      resolutionHours: 48,
      color: '#0d6efd',
      position: 30,
    },
    {
      name: 'low',
      displayName: 'Низкий',
      description: 'Вопрос или улучшение, не срочно',
      responseHours: 24,
      resolutionHours: 72,
      color: '#6c757d',
      position: 40,
    },
  ];

  for (const p of TICKET_PRIORITIES) {
    await prisma.ticketPriority.upsert({
      where: { name: p.name },
      create: { ...p, isSystem: true },
      update: {
        displayName: p.displayName,
        description: p.description,
        responseHours: p.responseHours,
        resolutionHours: p.resolutionHours,
        color: p.color,
        position: p.position,
      },
    });
  }
  console.log(`Приоритетов заявок: ${TICKET_PRIORITIES.length}`);

// 12. Статусы заявок
  const TICKET_STATUSES = [
    {
      name: 'new',
      displayName: 'Новая',
      description: 'Только создана, ещё не взята в работу',
      position: 10,
      isFinal: false,
    },
    {
      name: 'in_progress',
      displayName: 'В работе',
      description: 'Взята в работу исполнителем',
      position: 20,
      isFinal: false,
    },
    {
      name: 'waiting',
      displayName: 'Ожидание',
      description: 'Ожидание ответа от автора или внешних факторов',
      position: 30,
      isFinal: false,
    },
    {
      name: 'resolved',
      displayName: 'Решена',
      description: 'Проблема решена, ожидание подтверждения',
      position: 40,
      isFinal: true,
    },
    {
      name: 'closed',
      displayName: 'Закрыта',
      description: 'Заявка закрыта',
      position: 50,
      isFinal: true,
    },
    {
      name: 'rejected',
      displayName: 'Отклонена',
      description: 'Заявка отклонена (необоснованная, дубликат и т.п.)',
      position: 60,
      isFinal: true,
    },
  ];

  for (const s of TICKET_STATUSES) {
    await prisma.ticketStatus.upsert({
      where: { name: s.name },
      create: { ...s, isSystem: true },
      update: {
        displayName: s.displayName,
        description: s.description,
        position: s.position,
        isFinal: s.isFinal,
      },
    });
  }
  console.log(`Статусов заявок: ${TICKET_STATUSES.length}`);

    // 13. Трекер задач: доска по умолчанию
  const mainBoard = await prisma.taskBoard.upsert({
    where: { name: 'main' },
    create: {
      name: 'main',
      displayName: 'Разработка',
      description: 'Основная доска задач',
    },
    update: {},
  });

  // Колонки для доски
  const columns = [
    { name: 'Бэклог', order: 0, isDone: false },
    { name: 'В работе', order: 1, isDone: false },
    { name: 'Ревью', order: 2, isDone: false },
    { name: 'Готово', order: 3, isDone: true },
  ];

  for (const col of columns) {
    // Проверяем, есть ли уже колонка с таким именем на этой доске
    const existing = await prisma.taskColumn.findFirst({
      where: { boardId: mainBoard.id, name: col.name },
    });
    if (!existing) {
      await prisma.taskColumn.create({
        data: {
          boardId: mainBoard.id,
          name: col.name,
          order: col.order,
          isDone: col.isDone,
        },
      });
    }
  }

  // Демо-задача — только при SEED_DEMO=true
  if (process.env.SEED_DEMO === 'true') {
  // Добавим тестовую задачу в "Бэклог" (если задач еще нет)
  const backlogCol = await prisma.taskColumn.findFirst({
    where: { boardId: mainBoard.id, name: 'Бэклог' },
  });

  if (backlogCol) {
    const taskCount = await prisma.task.count({ where: { boardId: mainBoard.id } });
    if (taskCount === 0) {
      const adminUser = await prisma.user.findUnique({ where: { email: adminEmail } });
      if (adminUser) {
        await prisma.task.create({
          data: {
            boardId: mainBoard.id,
            columnId: backlogCol.id,
            title: 'Тестовая задача',
            description: 'Проверка работы Kanban',
            priority: 'MEDIUM',
            authorId: adminUser.id,
          },
        });
      }
    }
  }
  }

  console.log(`Доска задач: ${mainBoard.displayName} (колонок: ${columns.length})`);

  console.log('Seeding завершён.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
