import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { AdminPolicy } from '../../authorization/policies/admin.policy.js';
import type { AuthenticatedUserContext } from '../../auth/auth.constants.js';
import { PageGuideService } from './page-guide.service.js';
import { CreatePageGuideDto } from './dto/create-page-guide.dto.js';
import { UpdatePageGuideDto } from './dto/update-page-guide.dto.js';

@Controller(['dashboard', 'api/v1/dashboard'])
export class PageGuideController {
  constructor(private readonly guideService: PageGuideService) {}

  /**
   * 1. Public: Get guide for unauthenticated pages (e.g. claim account, register, login)
   */
  @Public()
  @Get('guides/public/:pageKey')
  async getPublicPageGuide(@Param('pageKey') pageKey: string) {
    const guide = await this.guideService.getPageGuide(pageKey, 'ALL');
    return {
      success: true,
      data: guide,
    };
  }

  /**
   * 2. Authenticated: Get guide for a page (Role-isolated: Student can't view Teacher guide, etc.)
   */
  @Can.Anyone()
  @Get('guides/:pageKey')
  async getPageGuide(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('pageKey') pageKey: string,
  ) {
    const guide = await this.guideService.getPageGuide(pageKey, user.role);
    return {
      success: true,
      data: guide,
    };
  }

  /**
   * 3. Authenticated: List available guides strictly filtered for the user's role
   */
  @Can.Anyone()
  @Get('guides')
  async listAllGuides(@CurrentUser() user: AuthenticatedUserContext) {
    const guides = await this.guideService.listAllGuides(user.role);
    return {
      success: true,
      total: guides.length,
      data: guides,
    };
  }

  /**
   * 4. Admin: Create a new page documentation/guide
   */
  @Can(AdminPolicy, 'manageUsers')
  @Post('admin/guides')
  async createGuide(
    @CurrentUser() user: AuthenticatedUserContext,
    @Body() dto: CreatePageGuideDto,
  ) {
    return this.guideService.createPageGuide(user.id, dto);
  }

  /**
   * 5. Admin: Update or customize documentation for any page
   */
  @Can(AdminPolicy, 'manageUsers')
  @Patch('admin/guides/:pageKey')
  async updateGuide(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('pageKey') pageKey: string,
    @Body() dto: UpdatePageGuideDto,
  ) {
    return this.guideService.updatePageGuide(user.id, pageKey, dto);
  }

  @Can(AdminPolicy, 'manageUsers')
  @Put('admin/guides/:pageKey')
  async putGuide(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('pageKey') pageKey: string,
    @Body() dto: UpdatePageGuideDto,
  ) {
    return this.guideService.updatePageGuide(user.id, pageKey, dto);
  }

  /**
   * 6. Admin: Delete/reset custom documentation for a page
   */
  @Can(AdminPolicy, 'manageUsers')
  @Delete('admin/guides/:pageKey')
  async deleteGuide(
    @CurrentUser() user: AuthenticatedUserContext,
    @Param('pageKey') pageKey: string,
  ) {
    return this.guideService.deletePageGuide(user.id, pageKey);
  }
}
