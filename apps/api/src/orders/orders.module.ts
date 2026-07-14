import { Module, forwardRef } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { OrdersController } from './orders.controller';
import { WarehouseModule } from '../warehouse/warehouse.module';
import { RealtimeModule } from '../realtime/realtime.module';
import { CrmModule } from '../crm/crm.module';
import { FinanceModule } from '../finance/finance.module';

@Module({
  imports: [WarehouseModule, CrmModule, FinanceModule, forwardRef(() => RealtimeModule)],
  controllers: [OrdersController],
  providers: [OrdersService],
  exports: [OrdersService],
})
export class OrdersModule {}
