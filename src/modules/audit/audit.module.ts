import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../../config/database/database.module';
import { AlertingService } from './alerting.service';
import { AuditService } from './audit.service';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [AlertingService, AuditService],
  exports: [AlertingService, AuditService],
})
export class AuditModule {}
