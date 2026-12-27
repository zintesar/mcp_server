import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../config/database/database.module';
import { SecurityModule } from '../security/security.module';
import { EvidenceToolsService } from './evidence-tools.service';
import { EvidenceService } from './evidence.service';

@Module({
  imports: [DatabaseModule, SecurityModule],
  providers: [EvidenceService, EvidenceToolsService],
  exports: [EvidenceService],
})
export class EvidenceModule {}
