import { Module } from '@nestjs/common';
import { SecurityModule } from '../security/security.module';
import {
  UAT_ADMIN_ALLOWED_PATHS,
  UAT_ADMIN_FETCH,
  UatAdminClient,
  type AllowedPathPattern,
} from './uat-admin.client';
import { UatAdminService } from './uat-admin.service';
import { UatAdminToolsService } from './uat-admin-tools.service';

export const UAT_ADMIN_GET_ALLOWLIST: readonly AllowedPathPattern[] = [
  '/payout-connectors',
  /^\/payout-connectors\/\d+$/,
  /^\/payout-connectors\/\d+\/cache-status$/,
  '/gateway-logs',
  '/banking-providers/api-logs',
];

@Module({
  imports: [SecurityModule],
  providers: [
    {
      provide: UAT_ADMIN_ALLOWED_PATHS,
      useValue: UAT_ADMIN_GET_ALLOWLIST,
    },
    {
      provide: UAT_ADMIN_FETCH,
      useValue: fetch,
    },
    UatAdminClient,
    UatAdminService,
    UatAdminToolsService,
  ],
  exports: [UatAdminClient, UatAdminService],
})
export class UatAdminModule {}
