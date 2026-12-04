-- AlterTable: the language of the account, for e-mails and messages ('en' or 'pt-BR').
ALTER TABLE "User" ADD COLUMN "language" TEXT NOT NULL DEFAULT 'en';
