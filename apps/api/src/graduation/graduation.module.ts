import { Module } from '@nestjs/common';
import { GraduationService } from './graduation.service';
import { GraduationController } from './graduation.controller';
import { CertificateService } from './certificate.service';
import { WhatsappModule } from '../whatsapp/whatsapp.module';

@Module({
  imports: [WhatsappModule],
  providers: [GraduationService, CertificateService],
  controllers: [GraduationController],
  exports: [GraduationService, CertificateService],
})
export class GraduationModule {}
