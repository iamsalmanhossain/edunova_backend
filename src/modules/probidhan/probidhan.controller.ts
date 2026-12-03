import { Controller, Get, Query } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ProbidhanService } from './probidhan.service.js';
import { SyncProbidhanQueryDto } from './dto/sync-probidhan.dto.js';

/**
 * Public Probidhan listing and offline-sync endpoints.
 */
@Controller('probidhan')
export class ProbidhanController {
  constructor(private readonly probidhanService: ProbidhanService) {}

  /**
   * Public: Fetch all active Probidhans with version & updatedAt for offline caching
   */
  @Public()
  @Get()
  async findAllActive() {
    return this.probidhanService.findAllActive();
  }

  /**
   * Public: Lightweight offline sync check
   */
  @Public()
  @Get('sync')
  async sync(@Query() query: SyncProbidhanQueryDto) {
    return this.probidhanService.syncByVersion(query.version ?? 0);
  }
}
