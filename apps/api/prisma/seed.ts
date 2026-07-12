/* eslint-disable no-console */
import { PrismaClient, Gender, Major } from '@prisma/client';
import * as argon2 from 'argon2';
import { randomBytes } from 'crypto';

const prisma = new PrismaClient();

// ---------------------------------------------------------------------------
// Permission catalogue and role mapping
// ---------------------------------------------------------------------------
const PERMISSIONS: Record<string, string> = {
  'dashboard.read': 'View dashboard & statistics',
  'students.read': 'View students',
  'students.create': 'Create students',
  'students.update': 'Update students',
  'students.delete': 'Delete students',
  'students.import': 'Import students',
  'students.export': 'Export students',
  'tokens.generate': 'Generate login tokens',
  'tokens.reset': 'Reset login tokens',
  'graduation.read': 'View graduation status',
  'graduation.update': 'Set graduation status',
  'announcement.read': 'View announcements',
  'announcement.write': 'Manage announcements',
  'whatsapp.read': 'View WhatsApp queue & logs',
  'whatsapp.send': 'Send / retry WhatsApp',
  'logs.read': 'View audit / security logs',
  'settings.read': 'View settings',
  'settings.update': 'Update settings',
  'users.manage': 'Manage admin users',
  'backup.manage': 'Manage backups',
};

const ROLE_PERMISSIONS: Record<string, string[] | '*'> = {
  SUPER_ADMIN: '*',
  ADMIN: [
    'dashboard.read',
    'students.read',
    'students.create',
    'students.update',
    'students.delete',
    'students.import',
    'students.export',
    'tokens.generate',
    'tokens.reset',
    'graduation.read',
    'graduation.update',
    'announcement.read',
    'announcement.write',
    'whatsapp.read',
    'whatsapp.send',
    'logs.read',
    'settings.read',
    'settings.update',
  ],
  OPERATOR: [
    'dashboard.read',
    'students.read',
    'students.create',
    'students.update',
    'students.export',
    'graduation.read',
    'graduation.update',
    'whatsapp.read',
    'whatsapp.send',
  ],
  VIEWER: ['dashboard.read', 'students.read', 'graduation.read', 'logs.read'],
};

// ---------------------------------------------------------------------------
// Academic structure
// ---------------------------------------------------------------------------
const MAJORS = [
  { code: 'RPL', name: 'Rekayasa Perangkat Lunak' },
  { code: 'TKJ', name: 'Teknik Komputer dan Jaringan' },
  { code: 'MM', name: 'Multimedia' },
  { code: 'AKL', name: 'Akuntansi dan Keuangan Lembaga' },
];

// ---------------------------------------------------------------------------
// Name pools for generating a realistic Indonesian student roster.
// Replace this with your real roster via the Import feature in production.
// ---------------------------------------------------------------------------
const FIRST_M = ['Ahmad', 'Budi', 'Dimas', 'Fajar', 'Gilang', 'Hendra', 'Irfan', 'Joko', 'Rizky', 'Bayu', 'Andi', 'Rangga', 'Yoga', 'Wahyu', 'Aditya'];
const FIRST_F = ['Ayu', 'Dewi', 'Fitri', 'Indah', 'Kartika', 'Lestari', 'Maya', 'Nadia', 'Putri', 'Rani', 'Sari', 'Tika', 'Wulan', 'Yuni', 'Salsa'];
const LAST = ['Pratama', 'Nugroho', 'Wijaya', 'Saputra', 'Ramadhan', 'Hidayat', 'Kusuma', 'Permana', 'Santoso', 'Maulana', 'Anggraini', 'Lestari', 'Wardani', 'Puspita', 'Handayani'];
const CITIES = ['Jakarta', 'Bandung', 'Surabaya', 'Semarang', 'Yogyakarta', 'Bekasi', 'Depok', 'Bogor'];

const usedNisn = new Set<string>();
const usedTokens = new Set<string>();
const TOKEN_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';

function uniqueNisn(): string {
  while (true) {
    const n = '00' + Math.floor(10000000 + Math.random() * 89999999).toString();
    const nisn = n.slice(0, 10);
    if (!usedNisn.has(nisn)) {
      usedNisn.add(nisn);
      return nisn;
    }
  }
}

function uniqueToken(): string {
  while (true) {
    const bytes = randomBytes(16);
    let t = '';
    for (let i = 0; i < 16; i++) t += TOKEN_ALPHABET[bytes[i] % TOKEN_ALPHABET.length];
    if (!usedTokens.has(t)) {
      usedTokens.add(t);
      return t;
    }
  }
}

function randomOf<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randomPhone(): string {
  return '08' + Math.floor(1000000000 + Math.random() * 8999999999).toString().slice(0, 10);
}

async function main() {
  console.log('🌱 Seeding database...');

  // --- Permissions & roles -------------------------------------------------
  for (const [key, description] of Object.entries(PERMISSIONS)) {
    await prisma.permission.upsert({ where: { key }, update: { description }, create: { key, description } });
  }
  const allPermissions = await prisma.permission.findMany();
  const permByKey = new Map(allPermissions.map((p) => [p.key, p.id]));

  for (const [roleName, perms] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.upsert({
      where: { name: roleName },
      update: {},
      create: { name: roleName, isSystem: true, description: `${roleName} role` },
    });
    const keys = perms === '*' ? Object.keys(PERMISSIONS) : perms;
    for (const key of keys) {
      const permissionId = permByKey.get(key)!;
      await prisma.rolePermission.upsert({
        where: { roleId_permissionId: { roleId: role.id, permissionId } },
        update: {},
        create: { roleId: role.id, permissionId },
      });
    }
  }
  console.log(`✅ ${Object.keys(PERMISSIONS).length} permissions, ${Object.keys(ROLE_PERMISSIONS).length} roles`);

  // --- Seed admin ----------------------------------------------------------
  const superRole = await prisma.role.findUniqueOrThrow({ where: { name: 'SUPER_ADMIN' } });
  const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@school.example';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin#12345';
  const passwordHash = await argon2.hash(adminPassword, { type: argon2.argon2id });
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      username: process.env.SEED_ADMIN_USERNAME ?? 'superadmin',
      fullName: 'Super Administrator',
      passwordHash,
      roleId: superRole.id,
      admin: { create: { department: 'IT' } },
    },
  });
  console.log(`✅ Admin user: ${adminEmail} (password from SEED_ADMIN_PASSWORD)`);

  // --- Majors & classes ----------------------------------------------------
  const majorRecords: Major[] = [];
  for (const m of MAJORS) {
    const major = await prisma.major.upsert({ where: { code: m.code }, update: {}, create: m });
    majorRecords.push(major);
  }
  const classRecords: { id: string; majorId: string; name: string }[] = [];
  for (const major of majorRecords) {
    for (let n = 1; n <= 2; n++) {
      const name = `XII ${major.code} ${n}`;
      const cls = await prisma.class.upsert({
        where: { name_majorId: { name, majorId: major.id } },
        update: {},
        create: { name, grade: 12, majorId: major.id },
      });
      classRecords.push({ id: cls.id, majorId: major.id, name });
    }
  }
  console.log(`✅ ${majorRecords.length} majors, ${classRecords.length} classes`);

  // --- Students (skip if already populated) --------------------------------
  const existing = await prisma.student.count();
  const TARGET = 160;
  if (existing >= TARGET) {
    console.log(`ℹ️  ${existing} students already present; skipping generation.`);
  } else {
    let created = 0;
    for (const cls of classRecords) {
      for (let i = 0; i < TARGET / classRecords.length; i++) {
        const isMale = Math.random() > 0.5;
        const first = isMale ? randomOf(FIRST_M) : randomOf(FIRST_F);
        const fullName = `${first} ${randomOf(LAST)}`;
        const wa = randomPhone();
        await prisma.student.create({
          data: {
            nisn: uniqueNisn(),
            nis: String(230000 + created + 1),
            fullName,
            gender: isMale ? Gender.MALE : Gender.FEMALE,
            birthPlace: randomOf(CITIES),
            birthDate: new Date(2007, Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 27)),
            address: `Jl. ${randomOf(LAST)} No. ${1 + Math.floor(Math.random() * 200)}`,
            phone: wa,
            whatsapp: wa,
            email: `${fullName.toLowerCase().replace(/\s+/g, '.')}${created}@student.example`,
            loginToken: uniqueToken(),
            classId: cls.id,
            majorId: cls.majorId,
            graduation: { create: { status: 'PENDING' } },
          },
        });
        created++;
      }
    }
    console.log(`✅ Generated ${created} students (unique NISN & tokens)`);
  }

  // --- Default settings ----------------------------------------------------
  const announcementDate = process.env.ANNOUNCEMENT_DATE ?? '2026-05-05';
  const announcementTime = process.env.ANNOUNCEMENT_TIME ?? '08:00';
  await prisma.setting.upsert({
    where: { key: 'announcement.datetime' },
    update: {},
    create: { key: 'announcement.datetime', value: `${announcementDate}T${announcementTime}:00` as any },
  });
  await prisma.setting.upsert({
    where: { key: 'school.name' },
    update: {},
    create: { key: 'school.name', value: (process.env.SCHOOL_NAME ?? 'SMK Negeri 1') as any },
  });
  console.log('✅ Default settings');

  console.log('🎉 Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
