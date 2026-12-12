PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_guilds` (
	`guildId` integer PRIMARY KEY NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_guilds`("guildId") SELECT "guildId" FROM `guilds`;--> statement-breakpoint
DROP TABLE `guilds`;--> statement-breakpoint
ALTER TABLE `__new_guilds` RENAME TO `guilds`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE TABLE `__new_markov4` (
	`messageId` integer,
	`word1` text,
	`word2` text,
	`word3` text,
	`word4` text,
	`word5` text,
	FOREIGN KEY (`messageId`) REFERENCES `messages`(`messageId`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_markov4`("messageId", "word1", "word2", "word3", "word4", "word5") SELECT "messageId", "word1", "word2", "word3", "word4", "word5" FROM `markov4`;--> statement-breakpoint
DROP TABLE `markov4`;--> statement-breakpoint
ALTER TABLE `__new_markov4` RENAME TO `markov4`;--> statement-breakpoint
CREATE INDEX `markov4_messageId_idx` ON `markov4` (`messageId`);--> statement-breakpoint
CREATE INDEX `markov4_prefix_idx` ON `markov4` (`word1`,`word2`,`word3`,`word4`);--> statement-breakpoint
CREATE TABLE `__new_messages` (
	`messageId` integer PRIMARY KEY NOT NULL,
	`userId` integer,
	`guildId` integer,
	`channelId` integer NOT NULL,
	`timestamp` text NOT NULL,
	`content` text NOT NULL,
	FOREIGN KEY (`userId`) REFERENCES `users`(`userId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`guildId`) REFERENCES `guilds`(`guildId`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_messages`("messageId", "userId", "guildId", "channelId", "timestamp", "content") SELECT "messageId", "userId", "guildId", "channelId", "timestamp", "content" FROM `messages`;--> statement-breakpoint
DROP TABLE `messages`;--> statement-breakpoint
ALTER TABLE `__new_messages` RENAME TO `messages`;--> statement-breakpoint
CREATE INDEX `messages_guildId` ON `messages` (`guildId`);--> statement-breakpoint
CREATE INDEX `messages_guildId_userId_idx` ON `messages` (`guildId`,`userId`);--> statement-breakpoint
CREATE INDEX `messages_channelId_idx` ON `messages` (`channelId`);--> statement-breakpoint
CREATE TABLE `__new_users` (
	`userId` integer PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`optedOut` integer DEFAULT false NOT NULL,
	`isBot` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_users`("userId", "username", "optedOut", "isBot") SELECT "userId", "username", "optedOut", "isBot" FROM `users`;--> statement-breakpoint
DROP TABLE `users`;--> statement-breakpoint
ALTER TABLE `__new_users` RENAME TO `users`;