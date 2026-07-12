import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
  UsePipes,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import { existsSync } from 'fs';
import { PublicService } from './public.service';
import { studentLoginSchema, StudentLoginDto } from './public.schema';
import { ZodValidationPipe } from '../common/pipes/zod-validation.pipe';
import { Public } from '../common/decorators';
import { getRequestMeta } from '../common/request-context';

@Controller('public')
export class PublicController {
  constructor(private readonly publicService: PublicService) {}

  @Public()
  @Post('student/login')
  @Throttle({ default: { limit: 10, ttl: 60000 } }) // anti brute-force / enumeration
  @UsePipes(new ZodValidationPipe(studentLoginSchema))
  login(@Body() dto: StudentLoginDto, @Req() req: Request) {
    return this.publicService.login(dto, getRequestMeta(req).ipAddress);
  }

  @Public()
  @Get('verify')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  verify(@Query('id') id: string, @Query('sig') sig: string) {
    return this.publicService.verify(id, sig);
  }

  @Public()
  @Get('certificate')
  @Throttle({ default: { limit: 15, ttl: 60000 } })
  async certificate(
    @Query('nisn') nisn: string,
    @Query('token') token: string,
    @Res() res: Response,
  ) {
    const path = await this.publicService.certificatePathFor(nisn, token);
    if (!existsSync(path)) throw new NotFoundException('File tidak ditemukan');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="SK-${nisn}.pdf"`);
    res.sendFile(path);
  }
}
