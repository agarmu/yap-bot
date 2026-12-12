-- Edited manually, not fully automatic

CREATE TABLE `markov4_prefix` (
	`prefixId` integer PRIMARY KEY NOT NULL,
	`word1` text,
	`word2` text,
	`word3` text,
	`word4` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_markov4_prefix_prefix` ON `markov4_prefix` (`word1`,`word2`,`word3`,`word4`);
--> statement-breakpoint
INSERT INTO `markov4_prefix` (word1, word2, word3, word4)
SELECT DISTINCT word1, word2, word3, word4 FROM markov4;
--> statement-breakpoint

CREATE TABLE `__markov4_tmp` (
	`messageId` text REFERENCES `messages`(`messageId`),
	`prefixId` integer REFERENCES markov4_prefix(prefixId),
	`nextPrefixId` integer REFERENCES markov4_prefix(prefixId),
	`word5` text
);
--> statement-breakpoint
INSERT INTO `__markov4_tmp` (messageId, prefixId, word5, nextPrefixId)
SELECT m.messageId, p.prefixId, m.word5, pn.prefixId as nextPrefixId
FROM `markov4` AS m
JOIN `markov4_prefix` AS p ON m.word1 IS p.word1 AND m.word2 IS p.word2 AND m.word3 IS p.word3 AND m.word4 IS p.word4
LEFT OUTER JOIN `markov4_prefix` AS pn ON m.word2 IS pn.word1 AND m.word3 IS pn.word2 AND m.word4 IS pn.word3 AND m.word5 IS pn.word4;
--> statement-breakpoint
DROP TABLE `markov4`;
--> statement-breakpoint
ALTER TABLE `__markov4_tmp` RENAME TO `markov4`;
--> statement-breakpoint
CREATE INDEX `markov4_messageId_idx` ON `markov4` (`messageId`);
--> statement-breakpoint
CREATE INDEX `markov4_prefix_idx` ON `markov4` (`prefixId`);
