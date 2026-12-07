-- AlterTable
ALTER TABLE "associations" ADD COLUMN     "description" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "instagram_url" TEXT,
ADD COLUMN     "website_url" TEXT;
