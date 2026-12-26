CREATE TABLE "queue" (
	"user_id" text NOT NULL,
	"id" text NOT NULL,
	"date" date NOT NULL,
	"arrived" integer NOT NULL,
	"service_id" text NOT NULL,
	"professional_id" text,
	"student_id" text,
	"guest_name" text,
	CONSTRAINT "queue_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
ALTER TABLE "queue" ADD CONSTRAINT "queue_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;