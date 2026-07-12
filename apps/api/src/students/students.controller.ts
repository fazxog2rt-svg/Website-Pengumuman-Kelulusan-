import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  UsePipes,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { Request, Response } from 'express';
import { StudentsService } from './students.service';
import { StudentsIoService } from './students-io.service';
import {
  bulkDeleteSchema,
  BulkDeleteDto,
  bulkUpdateSchema,
  BulkUpdateDto,
  createStudentSchema,
  CreateStudentDto,
  queryStudentsSchema,
  QueryStudentsDto,
  updateStudentSchema,
  UpdateStudentDto,
} from './students.schema';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { CurrentUser, RequirePermissions } from '../common/decorators';
import { getRequestMeta } from '../common/request-context';

@Controller('students')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudentsController {
  constructor(
    private readonly students: StudentsService,
    private readonly io: StudentsIoService,
    private readonly config: ConfigService,
  ) {}

  @Get()
  @RequirePermissions('students.read')
  list(@Query(new ZodValidationPipe(queryStudentsSchema)) query: QueryStudentsDto) {
    return this.students.findMany(query);
  }

  @Get(':id')
  @RequirePermissions('students.read')
  findOne(@Param('id', ParseUUIDPipe) id: string) {
    return this.students.findOne(id);
  }

  @Post()
  @RequirePermissions('students.create')
  create(
    @Body(new ZodValidationPipe(createStudentSchema)) dto: CreateStudentDto,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.students.create(dto, userId, getRequestMeta(req).ipAddress);
  }

  @Put(':id')
  @RequirePermissions('students.update')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body(new ZodValidationPipe(updateStudentSchema)) dto: UpdateStudentDto,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.students.update(id, dto, userId, getRequestMeta(req).ipAddress);
  }

  @Delete(':id')
  @RequirePermissions('students.delete')
  remove(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.students.remove(id, userId, getRequestMeta(req).ipAddress);
  }

  @Post('bulk/delete')
  @RequirePermissions('students.delete')
  @UsePipes(new ZodValidationPipe(bulkDeleteSchema))
  bulkDelete(@Body() dto: BulkDeleteDto, @CurrentUser('id') userId: string, @Req() req: Request) {
    return this.students.bulkDelete(dto.ids, userId, getRequestMeta(req).ipAddress);
  }

  @Post('bulk/update')
  @RequirePermissions('students.update')
  @UsePipes(new ZodValidationPipe(bulkUpdateSchema))
  bulkUpdate(@Body() dto: BulkUpdateDto, @CurrentUser('id') userId: string, @Req() req: Request) {
    return this.students.bulkUpdate(dto, userId, getRequestMeta(req).ipAddress);
  }

  @Post(':id/reset-token')
  @RequirePermissions('tokens.reset')
  resetToken(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser('id') userId: string,
    @Req() req: Request,
  ) {
    return this.students.resetToken(id, userId, getRequestMeta(req).ipAddress);
  }

  // ---- Import -------------------------------------------------------------
  @Post('import')
  @RequirePermissions('students.import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }))
  import(@UploadedFile() file: Express.Multer.File, @CurrentUser('id') userId: string) {
    if (!file) throw new BadRequestException('File is required');
    const isCsv = file.originalname.toLowerCase().endsWith('.csv') || file.mimetype === 'text/csv';
    return this.io.importWorkbook(file.buffer, isCsv, userId);
  }

  // ---- Export -------------------------------------------------------------
  @Get('export/excel')
  @RequirePermissions('students.export')
  async exportExcel(
    @Query(new ZodValidationPipe(queryStudentsSchema)) query: QueryStudentsDto,
    @Res() res: Response,
  ) {
    const buffer = await this.io.exportExcel(query);
    res
      .status(200)
      .setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
      .setHeader('Content-Disposition', 'attachment; filename="siswa.xlsx"')
      .send(buffer);
  }

  @Get('export/csv')
  @RequirePermissions('students.export')
  async exportCsv(
    @Query(new ZodValidationPipe(queryStudentsSchema)) query: QueryStudentsDto,
    @Res() res: Response,
  ) {
    const buffer = await this.io.exportCsv(query);
    res
      .status(200)
      .setHeader('Content-Type', 'text/csv')
      .setHeader('Content-Disposition', 'attachment; filename="siswa.csv"')
      .send(buffer);
  }

  @Get('export/pdf')
  @RequirePermissions('students.export')
  async exportPdf(
    @Query(new ZodValidationPipe(queryStudentsSchema)) query: QueryStudentsDto,
    @Res() res: Response,
  ) {
    const buffer = await this.io.exportPdf(query, this.config.get('school.name')!);
    res
      .status(200)
      .setHeader('Content-Type', 'application/pdf')
      .setHeader('Content-Disposition', 'attachment; filename="siswa.pdf"')
      .send(buffer);
  }
}
