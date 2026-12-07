-- People imported from the families CSV exist before their first ViaRézo login.
-- AlterTable
ALTER TABLE "users" ALTER COLUMN "viarezo_login" DROP NOT NULL;
