import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { createUserSchema, updateUserSchema } from '@cade/shared';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(private users: UsersService) {}

  @Get()
  @RequirePermissions('users:read')
  findAll(@CurrentUser('organizationId') orgId: string) {
    return this.users.findAll(orgId);
  }

  @Get(':id')
  @RequirePermissions('users:read')
  findOne(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.users.findOne(orgId, id);
  }

  @Post()
  @RequirePermissions('users:write')
  create(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.users.create(orgId, createUserSchema.parse(body));
  }

  @Patch(':id')
  @RequirePermissions('users:write')
  update(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.users.update(orgId, id, updateUserSchema.parse(body));
  }
}
