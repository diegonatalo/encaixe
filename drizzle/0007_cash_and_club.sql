ALTER TABLE "appointments" ADD COLUMN "payment" jsonb;--> statement-breakpoint
ALTER TABLE "plans" ADD COLUMN "club" jsonb;--> statement-breakpoint
ALTER TABLE "professionals" ADD COLUMN "commission" numeric(5, 2);