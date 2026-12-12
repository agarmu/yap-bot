PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_markov4` (
	`messageId` integer NOT NULL,
	`prefixId` integer NOT NULL,
	`nextPrefixId` integer,
	`word5` text,
	FOREIGN KEY (`messageId`) REFERENCES `messages`(`messageId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`prefixId`) REFERENCES `markov4_prefix`(`prefixId`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`nextPrefixId`) REFERENCES `markov4_prefix`(`prefixId`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_markov4`("messageId", "prefixId", "nextPrefixId", "word5") SELECT "messageId", "prefixId", "nextPrefixId", "word5" FROM `markov4`;--> statement-breakpoint
DROP TABLE `markov4`;--> statement-breakpoint
ALTER TABLE `__new_markov4` RENAME TO `markov4`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `markov4_prefix_idx_covering_messageId` ON `markov4` (`prefixId`,`messageId`);