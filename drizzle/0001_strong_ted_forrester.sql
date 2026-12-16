CREATE TABLE `analysis_history` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productName` varchar(200) NOT NULL,
	`price` varchar(80),
	`safeScore` int NOT NULL,
	`suspiciousPercentage` int NOT NULL,
	`resultJson` text NOT NULL,
	`analyzedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `analysis_history_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `feedback` (
	`id` int AUTO_INCREMENT NOT NULL,
	`productName` varchar(200) NOT NULL,
	`price` varchar(80),
	`satisfaction` enum('positive','negative') NOT NULL,
	`detail` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `feedback_id` PRIMARY KEY(`id`)
);
