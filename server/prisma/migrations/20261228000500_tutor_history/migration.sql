-- CreateTable
CREATE TABLE `TutorTurn` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `userId` VARCHAR(191) NOT NULL,
    `questionId` VARCHAR(191) NOT NULL,
    `mode` VARCHAR(16) NOT NULL,
    `ask` TEXT NOT NULL,
    `reply` MEDIUMTEXT NOT NULL,
    `stopped` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `TutorTurn_userId_questionId_id_idx`(`userId`, `questionId`, `id`),
    INDEX `TutorTurn_questionId_idx`(`questionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `TutorTurn` ADD CONSTRAINT `TutorTurn_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `TutorTurn` ADD CONSTRAINT `TutorTurn_questionId_fkey` FOREIGN KEY (`questionId`) REFERENCES `Question`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
