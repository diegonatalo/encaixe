ALTER TABLE "appointments" ADD COLUMN "gap" jsonb;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "gap" jsonb;--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "return_days" integer;--> statement-breakpoint
ALTER TABLE "standings" ADD COLUMN "gap" jsonb;