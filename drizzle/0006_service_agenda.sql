CREATE TABLE "appointments" (
	"user_id" text NOT NULL,
	"id" text NOT NULL,
	"date" date NOT NULL,
	"start_time" text NOT NULL,
	"minutes" integer NOT NULL,
	"professional_id" text NOT NULL,
	"service_id" text NOT NULL,
	"service_name" text NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"student_id" text,
	"guest_name" text,
	"status" text NOT NULL,
	"standing_id" text,
	CONSTRAINT "appointments_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "standings" (
	"user_id" text NOT NULL,
	"id" text NOT NULL,
	"student_id" text NOT NULL,
	"professional_id" text NOT NULL,
	"service_id" text NOT NULL,
	"minutes" integer NOT NULL,
	"weekday" smallint NOT NULL,
	"start_time" text NOT NULL,
	"since" date NOT NULL,
	CONSTRAINT "standings_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
ALTER TABLE "studio_settings" ADD COLUMN "agenda" text DEFAULT 'grid' NOT NULL;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "standings" ADD CONSTRAINT "standings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_user_id_date_idx" ON "appointments" USING btree ("user_id","date");