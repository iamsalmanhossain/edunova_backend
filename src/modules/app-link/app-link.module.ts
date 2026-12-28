import { Module } from '@nestjs/common';
import { AppLinkController } from './app-link.controller.js';
import { AppLinkService } from './app-link.service.js';

@Module({
  controllers: [AppLinkController],
  providers: [AppLinkService],
  exports: [AppLinkService],
})
export class AppLinkModule {}
