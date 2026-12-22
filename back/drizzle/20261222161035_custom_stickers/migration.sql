CREATE TABLE "custom_stickers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"owner_id" uuid NOT NULL,
	"url" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "messages" ADD COLUMN "sticker_url" text;--> statement-breakpoint
CREATE INDEX "custom_stickers_owner_idx" ON "custom_stickers" ("owner_id","created_at");--> statement-breakpoint
ALTER TABLE "custom_stickers" ADD CONSTRAINT "custom_stickers_owner_id_users_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE;