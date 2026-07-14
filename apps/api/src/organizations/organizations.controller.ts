import { Body, Controller, Get, Patch } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { OrganizationsService } from './organizations.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { updateOrganizationSchema } from '@cade/shared';

@ApiTags('organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(private orgs: OrganizationsService) {}

  @Get('me')
  @RequirePermissions('org:read')
  getMe(@CurrentUser('organizationId') orgId: string) {
    return this.orgs.get(orgId);
  }

  @Patch('me')
  @RequirePermissions('org:write')
  updateMe(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.orgs.update(orgId, updateOrganizationSchema.parse(body));
  }

  @Get('roles')
  @RequirePermissions('users:read')
  getRoles(@CurrentUser('organizationId') orgId: string) {
    return this.orgs.getRoles(orgId);
  }

  @Get('permissions')
  @RequirePermissions('users:read')
  getPermissions() {
    return this.orgs.getPermissions();
  }

  @Get('payment-types')
  @RequirePermissions('orders:read')
  getPaymentTypes(@CurrentUser('organizationId') orgId: string) {
    return this.orgs.getPaymentTypes(orgId);
  }
}
