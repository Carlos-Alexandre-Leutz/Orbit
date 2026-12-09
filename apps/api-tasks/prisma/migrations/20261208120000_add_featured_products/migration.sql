-- AlterTable
ALTER TABLE "Product" ADD COLUMN "featuredPosition" INTEGER;

-- AlterTable
ALTER TABLE "Store" ADD COLUMN "featuredEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "featuredCount" INTEGER NOT NULL DEFAULT 10;
