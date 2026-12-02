import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ProbidhanService } from './probidhan.service.js';

@Controller('probidhan')
export class ProbidhanController {
  constructor(private readonly probidhanService: ProbidhanService) {}

  @Public()
  @Get()
  async findAllActive() {
    return this.probidhanService.findAllActive();
  }
}
