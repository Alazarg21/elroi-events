import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { CreateOrganizerDto } from './dto/create-organizer.dto.js';
import { AddOrganizerMemberDto } from './dto/add-organizer-member.dto.js';
import { UpdateOrganizerMemberDto } from './dto/update-organizer-member.dto.js';
import { OrganizersService } from './organizers.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/organizers')
@UseGuards(JwtAuthGuard)
export class OrganizersController {
  constructor(private readonly organizersService: OrganizersService) {}

  @Post()
  @UseGuards(RolesGuard)
  @Roles('CUSTOMER')
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateOrganizerDto,
  ) {
    return this.organizersService.create(request.user.id, dto);
  }

  @Get(':id/dashboard')
  getDashboard(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizersService.getDashboard(id, request.user.id);
  }

  @Get('mine')
  findMine(@Req() request: AuthenticatedRequest) {
    return this.organizersService.findMine(request.user.id);
  }

  // Organizer team management — OWNER authorization is enforced in the service.
  @Get(':id/members')
  findOrganizerMembers(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizersService.findOrganizerMembers(
      id,
      request.user.id,
    );
  }

  @Post(':id/members')
  addOrganizerMember(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: AddOrganizerMemberDto,
  ) {
    return this.organizersService.addOrganizerMember(
      id,
      request.user.id,
      dto,
    );
  }

  @Patch(':id/members/:memberId')
  updateOrganizerMemberRole(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateOrganizerMemberDto,
  ) {
    return this.organizersService.updateOrganizerMemberRole(
      id,
      memberId,
      request.user.id,
      dto,
    );
  }

  @Patch(':id/members/:memberId/deactivate')
  deactivateOrganizerMember(
    @Param('id') id: string,
    @Param('memberId') memberId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizersService.deactivateOrganizerMember(
      id,
      memberId,
      request.user.id,
    );
  }

  @Get()
  @UseGuards(RolesGuard)
  @Roles('SUPER_ADMIN')
  findAll() {
    return this.organizersService.findAll();
  }

  @Get(':id')
  findOne(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizersService.findOne(
      id,
      request.user.id,
      request.user.roles,
    );
  }

  @Patch(':id/approve')
  @UseGuards(RolesGuard)
  @Roles('SUPER_ADMIN')
  approve(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.organizersService.approve(id, request.user.id);
  }

  @Patch(':id/reject')
  @UseGuards(RolesGuard)
  @Roles('SUPER_ADMIN')
  reject(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body('reason') reason: string,
  ) {
    return this.organizersService.reject(
      id,
      request.user.id,
      reason ?? '',
    );
  }
}
