CREATE TABLE `channel_members` (
	`channel_id` text NOT NULL,
	`user_id` text NOT NULL,
	`status` text NOT NULL,
	`invited_by` text,
	`follow` integer NOT NULL,
	`suggested_at` integer,
	`progress` real NOT NULL,
	`position` text,
	`finished_at` integer,
	`read_at` integer,
	`joined_at` integer,
	`created_at` integer NOT NULL,
	`shared_page` integer NOT NULL,
	PRIMARY KEY(`channel_id`, `user_id`)
);
--> statement-breakpoint
CREATE INDEX `channel_members_user_idx` ON `channel_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `reading_channels` (
	`id` text PRIMARY KEY NOT NULL,
	`page_id` text NOT NULL,
	`space_id` text NOT NULL,
	`owner_id` text NOT NULL,
	`title` text NOT NULL,
	`theme_from` text NOT NULL,
	`look` text,
	`look_at` integer,
	`created_at` integer NOT NULL,
	`closed_at` integer
);
--> statement-breakpoint
CREATE INDEX `reading_channels_page_idx` ON `reading_channels` (`page_id`);--> statement-breakpoint
ALTER TABLE `notifications` ADD `channel_id` text;