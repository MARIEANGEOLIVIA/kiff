CREATE TABLE "notification_states" (
	"user_id" uuid,
	"notification_id" text,
	"read" boolean,
	"dismissed" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_states_pkey" PRIMARY KEY("user_id","notification_id")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "notifications_cleared_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "notification_states" ADD CONSTRAINT "notification_states_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;