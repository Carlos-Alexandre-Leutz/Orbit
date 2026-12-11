import { Global, Module } from '@nestjs/common';
import { CartModule } from '../cart/cart.module';
import { CartService } from '../cart/cart.service';
import { CatalogModule } from '../catalog/catalog.module';
import { ProductsService } from '../catalog/products.service';
import { OrdersModule } from '../orders/orders.module';
import { OrdersService } from '../orders/orders.service';
import { createCustomerTools } from './customer-tools';
import { MlClient } from '../ml/ml-client';
import { createMlTools } from './ml-tools';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { MemoryFactsService } from '../memory/memory-facts.service';
import { createHandoffTools, HandoffPort } from './handoff-tools';
import { createKnowledgeTools } from './knowledge-tools';
import { createMemoryTools } from './memory-tools';
import { createWorkflowTools, WorkflowPort } from './workflow-tools';
import { createRestockTools } from './restock-tools';
import { createSellerTools } from './seller-tools';
import { createStoreTools } from './store-tools';
import { StoresModule } from '../stores/stores.module';
import { StoresService } from '../stores/stores.service';
import { PrismaService } from '../prisma/prisma.service';
import { GovernancePolicy } from '../policy/governance-policy';
import { loadPolicy } from '../policy/policy-loader';
import { ToolExecutor } from './tool-executor';
import { ToolRegistry } from './tool-registry';

/** The tool layer used by the agent loop. The approval gate comes from the ApprovalsModule (PBI-13). */
@Global()
@Module({
  imports: [CatalogModule, CartModule, OrdersModule, StoresModule],
  providers: [
    // The agents module plugs the analyst into this when the application starts.
    HandoffPort,
    // The workflows module plugs the workflow service into this.
    WorkflowPort,
    // Built by hand: its constructor takes the environment and `fetch`, which Nest cannot inject.
    { provide: MlClient, useFactory: () => new MlClient() },
    {
      provide: ToolRegistry,
      inject: [
        ProductsService,
        CartService,
        OrdersService,
        StoresService,
        PrismaService,
        MlClient,
        KnowledgeService,
        MemoryFactsService,
        HandoffPort,
        WorkflowPort,
      ],
      useFactory: (
        products: ProductsService,
        cart: CartService,
        orders: OrdersService,
        stores: StoresService,
        prisma: PrismaService,
        ml: MlClient,
        knowledge: KnowledgeService,
        facts: MemoryFactsService,
        port: HandoffPort,
        workflowPort: WorkflowPort,
      ) =>
        new ToolRegistry([
          ...createCustomerTools({ products, cart, orders }),
          ...createStoreTools({ products, stores }),
          ...createSellerTools({ products, stores, orders, prisma }),
          ...createMlTools({ ml, prisma, stores }),
          ...createRestockTools({ ml, prisma, stores }),
          ...createKnowledgeTools({ knowledge, stores }),
          ...createMemoryTools({ facts }),
          ...createHandoffTools({ port, stores }),
          ...createWorkflowTools({ port: workflowPort, prisma }),
        ]),
    },
    {
      // Checked against the real tools: a policy with a typo stops the API from starting.
      provide: GovernancePolicy,
      inject: [ToolRegistry, PrismaService],
      useFactory: (registry: ToolRegistry, prisma: PrismaService) =>
        loadPolicy(
          (name) => registry.get(name),
          (actorId, tool, since) =>
            prisma.auditEntry.count({
              where: {
                actorId,
                tool,
                occurredAt: { gte: since },
                outcome: { in: ['SUCCESS', 'FAILURE'] },
              },
            }),
        ),
    },
    ToolExecutor,
  ],
  exports: [
    ToolExecutor,
    ToolRegistry,
    GovernancePolicy,
    HandoffPort,
    WorkflowPort,
  ],
})
export class ToolsModule {}
