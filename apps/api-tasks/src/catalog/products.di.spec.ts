import { Test } from '@nestjs/testing';
import { ImageStorage } from '../images/image-storage';
import { PrismaService } from '../prisma/prisma.service';
import { ProductsService } from './products.service';

// The other specs build the service with `new`, which hides what Nest can and cannot inject at start-up.
describe('ProductsService dependency injection', () => {
  it('is built by Nest without a recommendation engine provider', async () => {
    const module = await Test.createTestingModule({
      providers: [
        ProductsService,
        { provide: PrismaService, useValue: {} },
        { provide: ImageStorage, useValue: {} },
      ],
    }).compile();
    expect(module.get(ProductsService)).toBeInstanceOf(ProductsService);
  });
});
