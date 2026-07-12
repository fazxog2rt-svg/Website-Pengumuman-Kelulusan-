import { Module } from '@nestjs/common';
import { StudentsService } from './students.service';
import { StudentsIoService } from './students-io.service';
import { StudentsController } from './students.controller';

@Module({
  providers: [StudentsService, StudentsIoService],
  controllers: [StudentsController],
  exports: [StudentsService],
})
export class StudentsModule {}
