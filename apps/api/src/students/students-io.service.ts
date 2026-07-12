import { BadRequestException, Injectable } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../prisma/prisma.service';
import { StudentsService } from './students.service';
import { AuditService } from '../audit/audit.service';
import { createStudentSchema } from './students.schema';

interface ImportResult {
  created: number;
  skipped: number;
  errors: { row: number; message: string }[];
}

const COLUMNS = [
  { header: 'NISN', key: 'nisn', width: 16 },
  { header: 'NIS', key: 'nis', width: 14 },
  { header: 'Nama', key: 'fullName', width: 30 },
  { header: 'Kelas', key: 'className', width: 16 },
  { header: 'Jurusan', key: 'majorName', width: 20 },
  { header: 'JK', key: 'gender', width: 8 },
  { header: 'WhatsApp', key: 'whatsapp', width: 18 },
  { header: 'Email', key: 'email', width: 26 },
  { header: 'Status', key: 'status', width: 14 },
  { header: 'Nilai', key: 'finalScore', width: 10 },
  { header: 'No SK', key: 'skNumber', width: 22 },
];

@Injectable()
export class StudentsIoService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly students: StudentsService,
    private readonly audit: AuditService,
  ) {}

  // ---- Import (Excel / CSV via ExcelJS) -----------------------------------
  async importWorkbook(buffer: Buffer, isCsv: boolean, actorId: string): Promise<ImportResult> {
    const workbook = new ExcelJS.Workbook();
    if (isCsv) {
      const { Readable } = await import('stream');
      await workbook.csv.read(Readable.from(buffer));
    } else {
      await workbook.xlsx.load(buffer as any);
    }
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new BadRequestException('No worksheet found');

    // Resolve class/major names to ids up front.
    const [classes, majors] = await Promise.all([
      this.prisma.class.findMany(),
      this.prisma.major.findMany(),
    ]);
    const classByName = new Map(classes.map((c) => [c.name.toLowerCase(), c.id]));
    const majorByName = new Map(majors.map((m) => [m.name.toLowerCase(), m.id]));
    const majorByCode = new Map(majors.map((m) => [m.code.toLowerCase(), m.id]));

    const header = (sheet.getRow(1).values as string[]).map((v) => String(v ?? '').trim().toLowerCase());
    const col = (name: string) => header.indexOf(name);

    const result: ImportResult = { created: 0, skipped: 0, errors: [] };

    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      const get = (name: string) => {
        const idx = col(name);
        return idx > 0 ? String(row.getCell(idx).value ?? '').trim() : '';
      };
      const nisn = get('nisn');
      if (!nisn) {
        result.skipped++;
        continue;
      }
      const className = get('kelas').toLowerCase();
      const majorName = get('jurusan').toLowerCase();
      const classId = classByName.get(className);
      const majorId = majorByName.get(majorName) ?? majorByCode.get(majorName);
      const genderRaw = get('jk').toUpperCase();
      const gender = ['L', 'M', 'MALE', 'LAKI-LAKI'].includes(genderRaw) ? 'MALE' : 'FEMALE';

      const candidate = {
        nisn,
        nis: get('nis') || undefined,
        fullName: get('nama'),
        gender,
        whatsapp: get('whatsapp') || undefined,
        email: get('email') || undefined,
        classId: classId!,
        majorId: majorId!,
      };
      const parsed = createStudentSchema.safeParse(candidate);
      if (!parsed.success) {
        result.errors.push({ row: r, message: parsed.error.errors[0]?.message ?? 'Invalid row' });
        continue;
      }
      try {
        await this.students.create(parsed.data, actorId);
        result.created++;
      } catch (err) {
        result.errors.push({ row: r, message: (err as Error).message });
      }
    }

    await this.audit.log({
      userId: actorId,
      action: 'student.import',
      entity: 'Student',
      metadata: { ...result },
    });
    return result;
  }

  // ---- Export helpers -----------------------------------------------------
  private async rows(query: any) {
    const students = await this.students.exportRows(query);
    return students.map((s) => ({
      nisn: s.nisn,
      nis: s.nis ?? '',
      fullName: s.fullName,
      className: s.class.name,
      majorName: s.major.name,
      gender: s.gender === 'MALE' ? 'L' : 'P',
      whatsapp: s.whatsapp ?? '',
      email: s.email ?? '',
      status: s.graduation?.status ?? 'PENDING',
      finalScore: s.graduation?.finalScore?.toString() ?? '',
      skNumber: s.graduation?.skNumber ?? '',
    }));
  }

  async exportExcel(query: any): Promise<Buffer> {
    const rows = await this.rows(query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Siswa');
    sheet.columns = COLUMNS;
    sheet.getRow(1).font = { bold: true };
    rows.forEach((row) => sheet.addRow(row));
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async exportCsv(query: any): Promise<Buffer> {
    const rows = await this.rows(query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Siswa');
    sheet.columns = COLUMNS;
    rows.forEach((row) => sheet.addRow(row));
    return Buffer.from(await workbook.csv.writeBuffer());
  }

  async exportPdf(query: any, schoolName: string): Promise<Buffer> {
    const rows = await this.rows(query);
    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ margin: 30, size: 'A4', layout: 'landscape' });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c as Buffer));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(16).text(`${schoolName} — Daftar Siswa`, { align: 'center' });
      doc.moveDown(0.5);
      doc.fontSize(9);

      const headers = ['NISN', 'Nama', 'Kelas', 'Jurusan', 'Status', 'Nilai', 'No SK'];
      const widths = [70, 150, 90, 110, 70, 45, 120];
      let y = doc.y;
      const drawRow = (cells: string[], bold = false) => {
        let x = 30;
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica');
        cells.forEach((cell, i) => {
          doc.text(cell, x, y, { width: widths[i], ellipsis: true });
          x += widths[i];
        });
        y += 18;
        if (y > 540) {
          doc.addPage();
          y = 40;
        }
      };
      drawRow(headers, true);
      rows.forEach((r) =>
        drawRow([r.nisn, r.fullName, r.className, r.majorName, r.status, r.finalScore, r.skNumber]),
      );
      doc.end();
    });
  }
}
