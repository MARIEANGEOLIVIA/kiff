ALTER TABLE "messages" ADD COLUMN "shared" jsonb;--> statement-breakpoint
ALTER TABLE "posts" ADD COLUMN "repost_of_id" uuid;--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_repost_once" UNIQUE("author_id","repost_of_id");--> statement-breakpoint
ALTER TABLE "posts" ADD CONSTRAINT "posts_repost_of_id_posts_id_fkey" FOREIGN KEY ("repost_of_id") REFERENCES "posts"("id") ON DELETE CASCADE;