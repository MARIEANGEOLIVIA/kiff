ALTER TABLE "comments" ADD COLUMN "reply_to_id" uuid;--> statement-breakpoint
ALTER TABLE "comments" ADD COLUMN "reply_to_author_id" uuid;--> statement-breakpoint
ALTER TABLE "loop_comments" ADD COLUMN "reply_to_id" uuid;--> statement-breakpoint
ALTER TABLE "loop_comments" ADD COLUMN "reply_to_author_id" uuid;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_reply_to_id_comments_id_fkey" FOREIGN KEY ("reply_to_id") REFERENCES "comments"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "comments" ADD CONSTRAINT "comments_reply_to_author_id_users_id_fkey" FOREIGN KEY ("reply_to_author_id") REFERENCES "users"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "loop_comments" ADD CONSTRAINT "loop_comments_reply_to_id_loop_comments_id_fkey" FOREIGN KEY ("reply_to_id") REFERENCES "loop_comments"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "loop_comments" ADD CONSTRAINT "loop_comments_reply_to_author_id_users_id_fkey" FOREIGN KEY ("reply_to_author_id") REFERENCES "users"("id") ON DELETE SET NULL;