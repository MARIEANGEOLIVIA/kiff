ALTER TABLE "loops" ADD COLUMN "repost_of_id" uuid;--> statement-breakpoint
ALTER TABLE "stories" ADD COLUMN "repost_of_id" uuid;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "allow_reposts" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "loops" ADD CONSTRAINT "loops_repost_once" UNIQUE("author_id","repost_of_id");--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_repost_once" UNIQUE("author_id","repost_of_id");--> statement-breakpoint
ALTER TABLE "loops" ADD CONSTRAINT "loops_repost_of_id_loops_id_fkey" FOREIGN KEY ("repost_of_id") REFERENCES "loops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "stories" ADD CONSTRAINT "stories_repost_of_id_stories_id_fkey" FOREIGN KEY ("repost_of_id") REFERENCES "stories"("id") ON DELETE CASCADE;