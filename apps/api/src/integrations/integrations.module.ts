import { Module } from '@nestjs/common';
import {
  IntegrationsService,
  FiscalProviderService,
  OplatiService,
  SmsByService,
  OneCExportService,
} from './integrations.service';
import { IntegrationsController } from './integrations.controller';

@Module({
  controllers: [IntegrationsController],
  providers: [
    IntegrationsService,
    FiscalProviderService,
    OplatiService,
    SmsByService,
    OneCExportService,
  ],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
