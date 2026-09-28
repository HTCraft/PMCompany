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
    ],
  },
    {
    name: 'moderator',
    displayName: 'Модератор',
    description: 'Модерация контента',
    isSystem: true,
    permissions: [
      'users.view',
      'organizations.view',   // ← добавить
      'classifieds.view',
      // ... остальные без изменений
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
    console.log(`Пароль: ${adminPassword} (смените после первого входа!)`);
  } else {
    adminId = existingAdmin.id;
    console.log(`Администратор уже существует: ${adminEmail}`);
  }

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
