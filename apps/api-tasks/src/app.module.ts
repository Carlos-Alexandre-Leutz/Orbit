import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AdminModule } from './admin/admin.module';
import { adminPath } from './admin/admin-path';
import { BillingModule } from './billing/billing.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { CartModule } from './cart/cart.module';
import { CatalogModule } from './catalog/catalog.module';
import { OrdersModule } from './orders/orders.module';
import { PrismaModule } from './prisma/prisma.module';
import { StoresModule } from './stores/stores.module';
import { ImagesModule } from './images/images.module';
import { ConnectorsModule } from './connectors/connectors.module';
import { CustomersModule } from './customers/customers.module';
import { DemoModule } from './demo/demo.module';
import { AuditModule } from './audit/audit.module';
import { CorrelationModule } from './correlation/correlation.module';
import { LlmModule } from './llm/llm.module';
import { ToolsModule } from './tools/tools.module';
import { ApprovalsModule } from './approvals/approvals.module';
import { RouterModule } from './agents/router/router.module';
import { AgentsModule } from './agents/agents.module';
import { KnowledgeModule } from './knowledge/knowledge.module';
import { MemoryModule } from './memory/memory.module';
import { WorkflowsModule } from './workflows/workflows.module';
import { PrivacyModule } from './privacy/privacy.module';

@Module({
  imports: [
    ...(adminPath() ? [AdminModule] : []),
    BillingModule,
    UsersModule,
    AuthModule,
    CatalogModule,
    CartModule,
    OrdersModule,
    PrismaModule,
    StoresModule,
    ImagesModule,
    CustomersModule,
    DemoModule,
    ConnectorsModule,
    AuditModule,
    CorrelationModule,
    LlmModule,
    ToolsModule,
    ApprovalsModule,
    RouterModule,
    KnowledgeModule,
    MemoryModule,
    WorkflowsModule,
    AgentsModule,
    PrivacyModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
