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
// Real student roster (100 students). Add or edit names here; each student gets
// a unique NISN + login token, an email, and a WhatsApp number generated below.
// ---------------------------------------------------------------------------
const MALE_NAMES = [
  'Muhammad Azzam Fadhil', 'Muhammad Zayyan Hafizh', 'Ahmad Rayyan Malik', 'Muhammad Faris Azka',
  'Yusuf Naufal Haidar', 'Muhammad Naufal Akbar', 'Ibrahim Zidan Arsyad', 'Muhammad Alfatih Ghani',
  'Ismail Rasyid Hanif', 'Muhammad Haikal Firdaus', 'Muhammad Arkan Hadi', 'Ayyub Fadlan Kareem',
  'Muhammad Rizqan Anwar', 'Abdullah Syafiq Hakim', 'Muhammad Athar Dzaki', 'Umar Faruq Nabil',
  'Muhammad Ammar Zhafran', 'Musa Ahsan Rafi', 'Muhammad Ilham Fawwaz', 'Ali Zaki Mubarak',
  'Muhammad Khairan Adnan', 'Hasan Aqil Ramadhan', 'Muhammad Luqman Arif', 'Malik Farhan Hafiz',
  'Muhammad Syauqi Imran', 'Ziyad Fathan Aziz', 'Muhammad Ghazi Salman', 'Ahmad Danish Fikri',
  'Muhammad Rafi Athallah', 'Bilal Nizar Akram', 'Muhammad Syamil Akhtar', 'Adam Zhafir Mahdi',
  'Muhammad Faeyza Kareem', 'Hamzah Rayhan Firman', 'Muhammad Fathan Arkan', 'Salman Harits Azhar',
  'Muhammad Irfan Syakir', 'Zain Malik Ridwan', 'Muhammad Ayman Farrel', 'Yahya Azzan Fikri',
  'Muhammad Aqsha Raihan', 'Khalid Naufal Arham', 'Muhammad Hilmi Ghifari', 'Thariq Fawwaz Nabil',
  'Muhammad Azriel Haidar', 'Utsman Dzulfikar Akbar', 'Muhammad Arsyad Zayyan', 'Harun Zaki Fadhlan',
  'Muhammad Fikran Adib', 'Abdurrahman Husein Malik',
];
const FEMALE_NAMES = [
  'Alesha Huda Zinnia', 'Aisyah Zahra Humaira', 'Khadijah Syakira Azzahra', 'Hafsah Nabila Aulia',
  'Fatimah Naurah Alya', 'Maryam Salsabila Putri', 'Syafira Elvina Kirana', 'Zulaikha Adiba Rahma',
  'Anindya Nasywa Zahira', 'Nadira Azzahra Khairunnisa', 'Rania Aulia Syakira', 'Aurel Najwa Humaira',
  'Amira Nabila Zahwa', 'Safiya Raihana Azizah', 'Alya Fadila Rahmah', 'Inara Khansa Azzahra',
  'Salma Nasyita Haniya', 'Afifah Zahira Syifa', 'Aqila Humaira Nabila', 'Nayla Khadijah Zahra',
  'Yasmin Aulia Rahma', 'Zhafira Aisyah Nabila', 'Noura Safina Huda', 'Adzkia Fathiya Zahra',
  'Mahira Salsabila Aziza', 'Alina Khairunnisa Putri', 'Shakila Azrina Humaira', 'Naura Hafsah Rahmah',
  'Azka Syafira Nabila', 'Sabrina Azzahra Khansa', 'Zahwa Maira Aulia', 'Haniya Syakira Nasywa',
  'Azzura Maryam Zahira', 'Kirana Afifah Rahma', 'Syifa Nabila Alya', 'Fatinah Zahra Aulia',
  'Fariha Naurah Amira', 'Jihan Salsabila Rahma', 'Azrina Khansa Aisyah', 'Amani Zahira Huda',
  'Raihana Khairunnisa', 'Nasyita Adiba Humaira', 'Fathiya Maryam Nabila', 'Laila Azzahra Rahmah',
  'Safa Aulia Zahwa', 'Zahira Alya Syafira', 'Munira Hafsah Rahma', 'Nabila Zulaikha Aziza',
  'Huda Alesha Khairunnisa', 'Azzahra Humaira Salsabila',
];
const LAST = ['Pratama', 'Nugroho', 'Wijaya', 'Saputra', 'Ramadhan', 'Hidayat', 'Kusuma', 'Permana', 'Santoso', 'Maulana'];
const CITIES = ['Jakarta', 'Bandung', 'Surabaya', 'Semarang', 'Yogyakarta', 'Bekasi', 'Depok', 'Bogor'];

// Combined roster with gender, interleaved so classes get a mix of both.
const ROSTER: { fullName: string; gender: Gender }[] = [];
const maxLen = Math.max(MALE_NAMES.length, FEMALE_NAMES.length);
for (let i = 0; i < maxLen; i++) {
  if (i < MALE_NAMES.length) ROSTER.push({ fullName: MALE_NAMES[i], gender: Gender.MALE });
  if (i < FEMALE_NAMES.length) ROSTER.push({ fullName: FEMALE_NAMES[i], gender: Gender.FEMALE });
}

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

  // --- Students (from the real roster; skip if already populated) ----------
  const existing = await prisma.student.count();
  if (existing >= ROSTER.length) {
    console.log(`ℹ️  ${existing} students already present; skipping generation.`);
  } else {
    let created = 0;
    for (const person of ROSTER) {
      // Distribute the roster evenly across the available classes.
      const cls = classRecords[created % classRecords.length];
      const slug = person.fullName.toLowerCase().replace(/[^a-z\s]/g, '').trim().replace(/\s+/g, '.');
      const wa = randomPhone();
      await prisma.student.create({
        data: {
          nisn: uniqueNisn(),
          nis: String(230001 + created),
          fullName: person.fullName,
          gender: person.gender,
          birthPlace: randomOf(CITIES),
          birthDate: new Date(2007, Math.floor(Math.random() * 12), 1 + Math.floor(Math.random() * 27)),
          address: `Jl. ${randomOf(LAST)} No. ${1 + Math.floor(Math.random() * 200)}`,
          phone: wa,
          whatsapp: wa,
          email: `${slug}.${created + 1}@student.example`,
          loginToken: uniqueToken(),
          classId: cls.id,
          majorId: cls.majorId,
          graduation: { create: { status: 'PENDING' } },
        },
      });
      created++;
    }
    console.log(`✅ Created ${created} students from roster (unique NISN & tokens)`);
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
