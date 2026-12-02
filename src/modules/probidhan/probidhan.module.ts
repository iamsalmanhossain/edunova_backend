/**
 * Dynamic Probidhan (Regulation) & CGPA Calculation Module
 */
import { Module } from '@nestjs/common';
import { CgpaCalculatorService } from './cgpa-calculator.service.js';
import { ProbidhanService } from './probidhan.service.js';
import { ProbidhanController } from './probidhan.controller.js';
import { CgpaController } from './cgpa.controller.js';
import { AdminProbidhanController } from './admin-probidhan.controller.js';

@Module({
  controllers: [
    ProbidhanController,
    CgpaController,
    AdminProbidhanController,
  ],
  providers: [CgpaCalculatorService, ProbidhanService],
  exports: [CgpaCalculatorService, ProbidhanService],
})
export class ProbidhanModule {}
