import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Put,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { AdminPolicy } from '../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../auth/auth.constants.js';
import { PageGuideData, PageGuideService } from './page-guide.service.js';

@Controller(['dashboard', 'api/v1/dashboard'])
export class PageGuideController {
  constructor(private readonly guideService: PageGuideService) {}

  /**
   * 1. Public / Authenticated: Get guide for a page
   */
  @Public()
  @Get('guides/:pageKey')
  async getPageGuide(@Param('pageKey') pageKey: string) {
    const guide = await this.guideService.getPageGuide(pageKey);
    return {
      success: true,
      data: guide,
    };
  }

  /**
   * 2. Public / Authenticated: List all guides
   */
  @Public()
  @Get('guides')
  async listAllGuides() {
    const guides = await this.guideService.listAllGuides();
    return {
      success: true,
      total: guides.length,
      data: guides,
    };
  }

  /**
   * 3. Admin: Update or customize documentation for any page
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch('admin/guides/:pageKey')
  async updateGuide(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('pageKey') pageKey: string,
    @Body() dto: Partial<PageGuideData>,
  ) {
    return this.guideService.updatePageGuide(user.id, pageKey, dto);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Put('admin/guides/:pageKey')
  async putGuide(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('pageKey') pageKey: string,
    @Body() dto: Partial<PageGuideData>,
  ) {
    return this.guideService.updatePageGuide(user.id, pageKey, dto);
  }
}
