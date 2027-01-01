-- AlterTable
ALTER TABLE "board_members" ADD COLUMN     "version" UUID NOT NULL DEFAULT gen_random_uuid();
