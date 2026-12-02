import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ProbidhanService } from './probidhan.service.js';
import { CalculateCgpaDto } from './dto/calculate-cgpa.dto.js';

@Controller('cgpa')
export class CgpaController {
  constructor(private readonly probidhanService: ProbidhanService) {}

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
