import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ProbidhanService } from './probidhan.service.js';
import { CalculateCgpaDto } from './dto/calculate-cgpa.dto.js';
import { LookupCgpaQueryDto } from './dto/lookup-cgpa.dto.js';

/**
 * Public CGPA lookup and stateless calculation endpoints.
 */
@Controller('cgpa')
export class CgpaController {
  constructor(private readonly probidhanService: ProbidhanService) {}

  /**
   * Public: Lookup saved semester GPAs by student roll number for Quick CGPA Calculator autofill
   */
  @Public()
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Get('lookup')
  async lookup(@Query() query: LookupCgpaQueryDto) {
    return this.probidhanService.lookupByRollNo(query);
  }

  /**
   * Public: Stateless standalone CGPA calculator
   */
  @Public()
  @Post('calculate')
  @HttpCode(HttpStatus.OK)
  async calculate(@Body() dto: CalculateCgpaDto) {
    return this.probidhanService.calculateStatelessCgpa(dto);
  }
}
