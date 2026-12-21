CREATE TABLE "loop_comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"loop_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "loop_comments_loop_idx" ON "loop_comments" ("loop_id","created_at");--> statement-breakpoint
ALTER TABLE "loop_comments" ADD CONSTRAINT "loop_comments_loop_id_loops_id_fkey" FOREIGN KEY ("loop_id") REFERENCES "loops"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "loop_comments" ADD CONSTRAINT "loop_comments_author_id_users_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE CASCADE;