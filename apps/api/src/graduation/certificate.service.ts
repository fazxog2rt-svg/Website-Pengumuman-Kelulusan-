import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as QRCode from 'qrcode';
import PDFDocument from 'pdfkit';
import { promises as fs } from 'fs';
import { join } from 'path';

interface CertificateData {
  fullName: string;
  nisn: string;
  className: string;
  majorName: string;
  finalScore?: string;
  skNumber: string;
  verificationId: string;
  graduatedAt: Date;
  qrDataUrl: string;
}

/** Generates QR codes and graduation certificate PDFs (SK). */
@Injectable()
export class CertificateService {
  private readonly storageDir = join(process.cwd(), 'storage', 'certificates');

  constructor(private readonly config: ConfigService) {}

  async qrDataUrl(verificationId: string, signature: string): Promise<string> {
    const url = `${this.config.get('publicAppUrl')}/verify/${verificationId}?sig=${signature}`;
    return QRCode.toDataURL(url, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
  }

  async generatePdf(data: CertificateData): Promise<string> {
    await fs.mkdir(this.storageDir, { recursive: true });
    const filename = `SK-${data.nisn}.pdf`;
    const filepath = join(this.storageDir, filename);
    const buffer = await this.renderBuffer(data);
    await fs.writeFile(filepath, buffer);
    return `/files/certificates/${filename}`;
  }

  async renderBuffer(data: CertificateData): Promise<Buffer> {
    const schoolName = this.config.get<string>('school.name')!;
    const principal = this.config.get<string>('school.principalName')!;

    return new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 60 });
      const chunks: Buffer[] = [];
      doc.on('data', (c) => chunks.push(c as Buffer));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Header
      doc.fontSize(20).font('Helvetica-Bold').text(schoolName.toUpperCase(), { align: 'center' });
      doc.moveDown(0.3);
      doc.fontSize(15).text('SURAT KETERANGAN KELULUSAN', { align: 'center' });
      doc.moveDown(0.2);
      doc.fontSize(11).font('Helvetica').text(`Nomor: ${data.skNumber}`, { align: 'center' });
      doc.moveTo(60, doc.y + 8).lineTo(535, doc.y + 8).stroke();
      doc.moveDown(1.5);

      doc.fontSize(11).text('Yang bertanda tangan di bawah ini, Kepala Sekolah menerangkan bahwa:');
      doc.moveDown(0.8);

      const field = (label: string, value: string) => {
        doc.font('Helvetica-Bold').text(`${label}`, { continued: true, width: 150 });
        doc.font('Helvetica').text(`  : ${value}`);
      };
      field('Nama', data.fullName);
      field('NISN', data.nisn);
      field('Kelas', data.className);
      field('Jurusan', data.majorName);
      if (data.finalScore) field('Nilai Akhir', data.finalScore);
      doc.moveDown(1);

      doc.font('Helvetica').text(
        'Berdasarkan hasil rapat kelulusan, siswa yang bersangkutan dinyatakan:',
      );
      doc.moveDown(0.5);
      doc.fontSize(22).font('Helvetica-Bold').fillColor('#15803d').text('LULUS', { align: 'center' });
      doc.fillColor('#000000').fontSize(11).font('Helvetica');
      doc.moveDown(1.5);

      // QR code
      const qrImage = Buffer.from(data.qrDataUrl.split(',')[1], 'base64');
      doc.image(qrImage, 60, doc.y, { width: 110 });
      doc.fontSize(8).text(`ID Verifikasi: ${data.verificationId}`, 60, doc.y + 112, { width: 150 });

      // Signature
      const dateStr = data.graduatedAt.toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      });
      doc.fontSize(11).text(dateStr, 360, doc.y - 120, { width: 175, align: 'center' });
      doc.text('Kepala Sekolah,', 360, doc.y, { width: 175, align: 'center' });
      doc.moveDown(3);
      doc.font('Helvetica-Bold').text(principal, 360, doc.y, { width: 175, align: 'center' });

      doc.end();
    });
  }
}
