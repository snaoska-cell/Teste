-- ============================================================================
-- Nocturna — Script SQL complet pour MySQL 8.0+ / MariaDB 10.6+
-- Base de données 100 % MySQL (InnoDB, utf8mb4)
-- Import : mysql -h 192.168.1.188 -u root < database/schema.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS `nocturna`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `nocturna`;

-- 1. Comptes Membres
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `pseudo` VARCHAR(64) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `role_id` VARCHAR(64) NOT NULL DEFAULT 'membre',
  `is_verified` TINYINT(1) NOT NULL DEFAULT 0,
  `verification_code` VARCHAR(16) NULL,
  `verification_expires_at` BIGINT NULL,
  `reset_code` VARCHAR(16) NULL,
  `reset_expires_at` BIGINT NULL,
  `recovery_key_hash` VARCHAR(255) NULL,
  `recovery_key_updated_at` DATETIME NULL,
  `is_suspended` TINYINT(1) NOT NULL DEFAULT 0,
  `self_suspended` TINYINT(1) NOT NULL DEFAULT 0,
  `suspension_reason` VARCHAR(500) NOT NULL DEFAULT '',
  `suspended_until` DATETIME NULL,
  `suspended_at` DATETIME NULL,
  `suspended_by_name` VARCHAR(80) NOT NULL DEFAULT '',
  `suspension_appeal_status` VARCHAR(24) NOT NULL DEFAULT 'none',
  `suspension_appeal_message` TEXT NULL,
  `suspension_appeal_reply` TEXT NULL,
  `suspension_appeal_created_at` DATETIME NULL,
  `suspension_appeal_reviewed_by` VARCHAR(80) NOT NULL DEFAULT '',
  `suspension_appeal_reviewed_at` DATETIME NULL,
  `two_factor_enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `two_factor_code` VARCHAR(16) NULL,
  `two_factor_expires_at` BIGINT NULL,
  `two_factor_pending_token` VARCHAR(128) NULL,
  `two_factor_attempts` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_users_email` (`email`),
  KEY `idx_users_role` (`role_id`),
  KEY `idx_users_2fa_token` (`two_factor_pending_token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Comptes Staff / Administrateurs
CREATE TABLE IF NOT EXISTS `admins` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(191) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `name` VARCHAR(80) NOT NULL DEFAULT 'Staff Nocturna',
  `role_id` VARCHAR(64) NOT NULL DEFAULT 'fondateur',
  `specialty` VARCHAR(160) NOT NULL DEFAULT '',
  `show_on_team` TINYINT(1) NOT NULL DEFAULT 1,
  `recovery_key_hash` VARCHAR(255) NULL,
  `recovery_key_updated_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admins_email` (`email`),
  KEY `idx_admins_role` (`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Rôles & Groupes (Hiérarchie + Permissions)
CREATE TABLE IF NOT EXISTS `staff_roles` (
  `id` VARCHAR(64) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `color` VARCHAR(32) NOT NULL DEFAULT 'amber',
  `name_html` TEXT NULL,
  `permissions_json` TEXT NOT NULL,
  `is_founder` TINYINT(1) NOT NULL DEFAULT 0,
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_staff_roles_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Sessions (Membres & Staff)
CREATE TABLE IF NOT EXISTS `sessions` (
  `token` VARCHAR(128) NOT NULL,
  `user_id` INT NOT NULL,
  `role` VARCHAR(16) NOT NULL,
  `expires_at` BIGINT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`token`),
  KEY `idx_sessions_user_role` (`user_id`, `role`),
  KEY `idx_sessions_expires` (`expires_at`),
  CONSTRAINT `chk_sessions_role` CHECK (`role` IN ('user', 'admin'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Candidatures Staff
CREATE TABLE IF NOT EXISTS `applications` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `pseudo` VARCHAR(64) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `position` VARCHAR(100) NOT NULL,
  `age` INT NULL,
  `discord` VARCHAR(80) NULL,
  `has_microphone` VARCHAR(16) NOT NULL DEFAULT 'Non',
  `was_staff_before` VARCHAR(16) NOT NULL DEFAULT 'Non',
  `rp_seniority` VARCHAR(120) NOT NULL DEFAULT '',
  `rules_read` VARCHAR(64) NOT NULL DEFAULT '',
  `availability` VARCHAR(500) NULL,
  `experience` TEXT NULL,
  `conflict_situation` TEXT NULL,
  `impartiality_situation` TEXT NULL,
  `urgency_situation` TEXT NULL,
  `why_aetheria` TEXT NULL,
  `strengths_weaknesses` TEXT NULL,
  `motivation` TEXT NOT NULL,
  `q1_motivation` TEXT NULL,
  `q2_why_you` TEXT NULL,
  `q3_qualities` TEXT NULL,
  `q4_flaws` TEXT NULL,
  `q5_server_interest` TEXT NULL,
  `q6_team_contribution` TEXT NULL,
  `q7_composure` TEXT NULL,
  `q8_teamwork` TEXT NULL,
  `q9_helper_role` TEXT NULL,
  `q10_ambition` TEXT NULL,
  `q11_insults` TEXT NULL,
  `q12_sanction_error` TEXT NULL,
  `q13_staff_abuse` TEXT NULL,
  `q14_deathmatch` TEXT NULL,
  `q15_combat_log` TEXT NULL,
  `q16_friend_impartiality` TEXT NULL,
  `q17_aggressive_player` TEXT NULL,
  `q18_ticket_surge` TEXT NULL,
  `q19_new_player` TEXT NULL,
  `q20_colleague_disagreement` TEXT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'En attente',
  `refusal_reason` TEXT NULL,
  `scores_json` TEXT NULL,
  `total_score` INT NULL,
  `appeal_message` TEXT NULL,
  `appeal_status` VARCHAR(24) NOT NULL DEFAULT 'none',
  `appeal_reply` TEXT NULL,
  `reviewed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_applications_user` (`user_id`),
  CONSTRAINT `fk_applications_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Messages de Contact Publics
CREATE TABLE IF NOT EXISTS `contact_messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(80) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `category` VARCHAR(80) NOT NULL,
  `subject` VARCHAR(160) NOT NULL,
  `message` TEXT NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Nouveau',
  `admin_reply` TEXT NULL,
  `replied_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tickets Support
CREATE TABLE IF NOT EXISTS `tickets` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `pseudo` VARCHAR(64) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `category` VARCHAR(80) NOT NULL,
  `subject` VARCHAR(180) NOT NULL,
  `status` VARCHAR(32) NOT NULL DEFAULT 'Ouvert',
  `handled_by_admin_id` INT NULL,
  `handled_by_admin_name` VARCHAR(80) NOT NULL DEFAULT '',
  `auto_close_at` DATETIME NULL,
  `closing_initiated_by` VARCHAR(80) NOT NULL DEFAULT '',
  `rating_expires_at` DATETIME NULL,
  `rating_dismissed` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `closed_at` DATETIME NULL,
  PRIMARY KEY (`id`),
  KEY `idx_tickets_user` (`user_id`),
  KEY `idx_tickets_status` (`status`),
  CONSTRAINT `fk_tickets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Messages des Tickets
CREATE TABLE IF NOT EXISTS `ticket_messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `sender_role` VARCHAR(16) NOT NULL,
  `sender_name` VARCHAR(120) NOT NULL,
  `admin_id` INT NULL,
  `message` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ticket_messages_ticket` (`ticket_id`),
  CONSTRAINT `chk_ticket_sender_role` CHECK (`sender_role` IN ('player', 'admin')),
  CONSTRAINT `fk_ticket_messages_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Évaluations des Tickets
CREATE TABLE IF NOT EXISTS `ticket_ratings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `ticket_id` INT NOT NULL,
  `staff_admin_id` INT NULL,
  `staff_name` VARCHAR(80) NOT NULL DEFAULT '',
  `user_id` INT NOT NULL,
  `player_pseudo` VARCHAR(64) NOT NULL DEFAULT '',
  `rating` INT NOT NULL,
  `comment` VARCHAR(600) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ticket_ratings_ticket` (`ticket_id`),
  KEY `idx_ticket_ratings_staff` (`staff_admin_id`),
  CONSTRAINT `chk_ticket_rating_range` CHECK (`rating` >= 0 AND `rating` <= 5),
  CONSTRAINT `fk_ticket_ratings_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_ticket_ratings_admin` FOREIGN KEY (`staff_admin_id`) REFERENCES `admins` (`id`) ON DELETE SET NULL,
  CONSTRAINT `fk_ticket_ratings_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Modèles Rapides de Tickets (Macros)
CREATE TABLE IF NOT EXISTS `ticket_macros` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `title` VARCHAR(100) NOT NULL,
  `category` VARCHAR(60) NOT NULL DEFAULT 'Général',
  `content` TEXT NOT NULL,
  `created_by_name` VARCHAR(80) NOT NULL DEFAULT 'Direction',
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 11. Configuration SMTP
CREATE TABLE IF NOT EXISTS `smtp_config` (
  `id` INT NOT NULL,
  `smtp_email` VARCHAR(191) NOT NULL,
  `smtp_pass` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 12. Postes & Offres de Recrutement
CREATE TABLE IF NOT EXISTS `recruitment_offers` (
  `id` VARCHAR(80) NOT NULL,
  `title` VARCHAR(100) NOT NULL,
  `department` VARCHAR(100) NOT NULL,
  `commitment` VARCHAR(100) NOT NULL DEFAULT '',
  `slots` VARCHAR(80) NOT NULL,
  `summary` TEXT NOT NULL,
  `requirements_json` TEXT NOT NULL,
  `is_open` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 13. Fiches Publiques Page Équipe
CREATE TABLE IF NOT EXISTS `team_members` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(80) NOT NULL,
  `role_id` VARCHAR(64) NOT NULL,
  `specialty` VARCHAR(160) NOT NULL DEFAULT '',
  `avatar_url` VARCHAR(1000) NOT NULL DEFAULT '',
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 14. Charte & Règlement (Sections)
CREATE TABLE IF NOT EXISTS `rule_sections` (
  `id` VARCHAR(80) NOT NULL,
  `title` VARCHAR(120) NOT NULL,
  `subtitle` VARCHAR(320) NOT NULL DEFAULT '',
  `sort_order` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_by_id` INT NULL,
  `updated_by_name` VARCHAR(80) NOT NULL DEFAULT 'Ruben',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 15. Charte & Règlement (Articles)
CREATE TABLE IF NOT EXISTS `rule_items` (
  `id` VARCHAR(80) NOT NULL,
  `section_id` VARCHAR(80) NOT NULL,
  `title` VARCHAR(160) NOT NULL,
  `short_desc` VARCHAR(360) NOT NULL DEFAULT '',
  `details` TEXT NOT NULL,
  `sanction` VARCHAR(550) NOT NULL DEFAULT '',
  `sort_order` INT NOT NULL DEFAULT 0,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_by_id` INT NULL,
  `updated_by_name` VARCHAR(80) NOT NULL DEFAULT 'Ruben',
  PRIMARY KEY (`id`),
  KEY `idx_rule_items_section` (`section_id`),
  CONSTRAINT `fk_rule_items_section` FOREIGN KEY (`section_id`) REFERENCES `rule_sections` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 16. Métadonnées du Règlement
CREATE TABLE IF NOT EXISTS `rules_meta` (
  `id` INT NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_by_id` INT NULL,
  `updated_by_name` VARCHAR(80) NOT NULL DEFAULT 'Ruben',
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_rules_meta_singleton` CHECK (`id` = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 17. Journal d'Activité Admin (Logs)
CREATE TABLE IF NOT EXISTS `admin_logs` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `actor_id` INT NULL,
  `actor_name` VARCHAR(80) NOT NULL,
  `actor_role_name` VARCHAR(80) NOT NULL DEFAULT '',
  `category` VARCHAR(32) NOT NULL,
  `action` VARCHAR(240) NOT NULL,
  `details` VARCHAR(650) NOT NULL DEFAULT '',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_admin_logs_actor` (`actor_id`),
  KEY `idx_admin_logs_cat` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 18. Avertissements Joueurs
CREATE TABLE IF NOT EXISTS `user_warnings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `admin_id` INT NULL,
  `admin_name` VARCHAR(80) NOT NULL DEFAULT 'Staff',
  `severity` VARCHAR(24) NOT NULL DEFAULT 'Modéré',
  `reason` VARCHAR(550) NOT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `expires_at` DATETIME NULL,
  `appeal_status` VARCHAR(24) NOT NULL DEFAULT 'none',
  `appeal_message` TEXT NULL,
  `appeal_reply` TEXT NULL,
  `appeal_created_at` DATETIME NULL,
  `appeal_reviewed_by` VARCHAR(80) NOT NULL DEFAULT '',
  `appeal_reviewed_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_warnings_user` (`user_id`),
  CONSTRAINT `fk_user_warnings_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 19. Notes Privées Staff sur les Joueurs
CREATE TABLE IF NOT EXISTS `user_staff_notes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `admin_id` INT NULL,
  `admin_name` VARCHAR(80) NOT NULL DEFAULT 'Staff',
  `content` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_user_staff_notes_user` (`user_id`),
  CONSTRAINT `fk_user_staff_notes_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 20. Configuration Webhooks Discord
CREATE TABLE IF NOT EXISTS `discord_webhook_settings` (
  `id` INT NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `default_webhook_url` VARCHAR(500) NOT NULL DEFAULT '',
  `applications_webhook_url` VARCHAR(500) NOT NULL DEFAULT '',
  `tickets_webhook_url` VARCHAR(500) NOT NULL DEFAULT '',
  `sanctions_webhook_url` VARCHAR(500) NOT NULL DEFAULT '',
  `notify_applications` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_tickets` TINYINT(1) NOT NULL DEFAULT 1,
  `notify_sanctions` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  CONSTRAINT `chk_webhook_singleton` CHECK (`id` = 1)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 21. Sanctions Disciplinaires Staff
CREATE TABLE IF NOT EXISTS `staff_sanctions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staff_admin_id` INT NOT NULL,
  `type` VARCHAR(32) NOT NULL,
  `severity` VARCHAR(24) NOT NULL DEFAULT 'Modéré',
  `reason` TEXT NOT NULL,
  `duration_label` VARCHAR(64) NOT NULL DEFAULT '',
  `expires_at` DATETIME NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `issued_by_id` INT NULL,
  `issued_by_name` VARCHAR(80) NOT NULL DEFAULT 'Direction',
  `resolved_by_name` VARCHAR(80) NOT NULL DEFAULT '',
  `resolved_at` DATETIME NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_staff_sanctions_admin` (`staff_admin_id`),
  CONSTRAINT `chk_staff_sanction_type` CHECK (`type` IN ('Avertissement', 'Blâme', 'Rétrogradation', 'Suspension')),
  CONSTRAINT `fk_staff_sanctions_admin` FOREIGN KEY (`staff_admin_id`) REFERENCES `admins` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 22. Notes Dossiers Staff
CREATE TABLE IF NOT EXISTS `staff_dossier_notes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `staff_admin_id` INT NOT NULL,
  `author_admin_id` INT NULL,
  `author_name` VARCHAR(80) NOT NULL DEFAULT 'Direction',
  `content` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_staff_dossier_notes_admin` (`staff_admin_id`),
  CONSTRAINT `fk_staff_dossier_notes_admin` FOREIGN KEY (`staff_admin_id`) REFERENCES `admins` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 23. Définitions des Badges
CREATE TABLE IF NOT EXISTS `badges` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `slug` VARCHAR(80) NOT NULL,
  `name` VARCHAR(80) NOT NULL,
  `description` VARCHAR(360) NOT NULL DEFAULT '',
  `icon` VARCHAR(32) NOT NULL DEFAULT 'award',
  `color` VARCHAR(32) NOT NULL DEFAULT 'amber',
  `attribution_mode` VARCHAR(24) NOT NULL DEFAULT 'manual',
  `rule_type` VARCHAR(48) NOT NULL DEFAULT 'manual',
  `rule_value` INT NOT NULL DEFAULT 0,
  `rule_ref_date` VARCHAR(40) NOT NULL DEFAULT '',
  `rule_end_date` VARCHAR(40) NOT NULL DEFAULT '',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `sort_order` INT NOT NULL DEFAULT 0,
  `created_by_name` VARCHAR(80) NOT NULL DEFAULT 'Direction',
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_badges_slug` (`slug`),
  CONSTRAINT `chk_badges_mode` CHECK (`attribution_mode` IN ('manual', 'claimable', 'automatic'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 24. Badges Obtenus par les Membres
CREATE TABLE IF NOT EXISTS `user_badges` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `user_id` INT NOT NULL,
  `badge_id` INT NOT NULL,
  `awarded_source` VARCHAR(24) NOT NULL DEFAULT 'manual',
  `awarded_by_admin_id` INT NULL,
  `awarded_by_name` VARCHAR(80) NOT NULL DEFAULT '',
  `award_note` VARCHAR(280) NOT NULL DEFAULT '',
  `awarded_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_user_badges_pair` (`user_id`, `badge_id`),
  KEY `idx_user_badges_user` (`user_id`),
  KEY `idx_user_badges_badge` (`badge_id`),
  CONSTRAINT `chk_user_badges_source` CHECK (`awarded_source` IN ('manual', 'claim', 'auto')),
  CONSTRAINT `fk_user_badges_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_badges_badge` FOREIGN KEY (`badge_id`) REFERENCES `badges` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_badges_admin` FOREIGN KEY (`awarded_by_admin_id`) REFERENCES `admins` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 25. Suivi des Migrations Internes
CREATE TABLE IF NOT EXISTS `app_migrations` (
  `id` VARCHAR(80) NOT NULL,
  `applied_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 26. Salons Sociaux / Horreur
CREATE TABLE IF NOT EXISTS `social_channels` (
  `id` VARCHAR(64) NOT NULL,
  `category` VARCHAR(64) NOT NULL DEFAULT 'Échanges',
  `name` VARCHAR(80) NOT NULL,
  `description` VARCHAR(320) NOT NULL DEFAULT '',
  `channel_type` VARCHAR(32) NOT NULL DEFAULT 'feed',
  `is_horror` TINYINT(1) NOT NULL DEFAULT 0,
  `is_closed` TINYINT(1) NOT NULL DEFAULT 0,
  `closed_reason` VARCHAR(260) NOT NULL DEFAULT '',
  `closed_by_name` VARCHAR(80) NOT NULL DEFAULT '',
  `closed_at` DATETIME NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 27. Permissions par Salon et par Rôle (Voir / Écrire / Invisible)
CREATE TABLE IF NOT EXISTS `social_channel_role_permissions` (
  `channel_id` VARCHAR(64) NOT NULL,
  `role_id` VARCHAR(64) NOT NULL,
  `can_view` TINYINT(1) NOT NULL DEFAULT 1,
  `can_send` TINYINT(1) NOT NULL DEFAULT 1,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`channel_id`, `role_id`),
  KEY `idx_scrp_role` (`role_id`),
  CONSTRAINT `fk_scrp_channel` FOREIGN KEY (`channel_id`) REFERENCES `social_channels` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_scrp_role` FOREIGN KEY (`role_id`) REFERENCES `staff_roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 28. Publications des Salons
CREATE TABLE IF NOT EXISTS `social_posts` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `channel_id` VARCHAR(64) NOT NULL,
  `author_type` VARCHAR(16) NOT NULL,
  `author_id` INT NOT NULL,
  `author_name` VARCHAR(80) NOT NULL,
  `author_role_id` VARCHAR(64) NOT NULL DEFAULT 'membre',
  `title` VARCHAR(160) NOT NULL DEFAULT '',
  `content` TEXT NOT NULL,
  `horror_genre` VARCHAR(64) NOT NULL DEFAULT '',
  `horror_intensity` VARCHAR(32) NOT NULL DEFAULT '',
  `is_pinned` TINYINT(1) NOT NULL DEFAULT 0,
  `is_locked` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_social_posts_channel` (`channel_id`, `is_pinned`, `id`),
  CONSTRAINT `chk_social_post_author_type` CHECK (`author_type` IN ('user', 'admin')),
  CONSTRAINT `fk_social_posts_channel` FOREIGN KEY (`channel_id`) REFERENCES `social_channels` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 29. Options des Scénarios à Choix Multiples
CREATE TABLE IF NOT EXISTS `social_poll_options` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `post_id` INT NOT NULL,
  `label` VARCHAR(160) NOT NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_social_poll_options_post` (`post_id`),
  CONSTRAINT `fk_social_poll_options_post` FOREIGN KEY (`post_id`) REFERENCES `social_posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 30. Votes sur les Scénarios à Choix Multiples
CREATE TABLE IF NOT EXISTS `social_poll_votes` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `post_id` INT NOT NULL,
  `option_id` INT NOT NULL,
  `voter_type` VARCHAR(16) NOT NULL,
  `voter_id` INT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_social_poll_votes_voter` (`post_id`, `voter_type`, `voter_id`),
  KEY `idx_social_poll_votes_option` (`option_id`),
  CONSTRAINT `chk_social_vote_type` CHECK (`voter_type` IN ('user', 'admin')),
  CONSTRAINT `fk_social_poll_votes_post` FOREIGN KEY (`post_id`) REFERENCES `social_posts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_social_poll_votes_option` FOREIGN KEY (`option_id`) REFERENCES `social_poll_options` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 31. Réactions Emoji sur les Publications
CREATE TABLE IF NOT EXISTS `social_post_reactions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `post_id` INT NOT NULL,
  `emoji` VARCHAR(32) NOT NULL,
  `actor_type` VARCHAR(16) NOT NULL,
  `actor_id` INT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_social_reactions_actor` (`post_id`, `emoji`, `actor_type`, `actor_id`),
  CONSTRAINT `chk_social_reaction_actor` CHECK (`actor_type` IN ('user', 'admin')),
  CONSTRAINT `fk_social_reactions_post` FOREIGN KEY (`post_id`) REFERENCES `social_posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 32. Réponses / Fils sur les Publications
CREATE TABLE IF NOT EXISTS `social_post_replies` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `post_id` INT NOT NULL,
  `author_type` VARCHAR(16) NOT NULL,
  `author_id` INT NOT NULL,
  `author_name` VARCHAR(80) NOT NULL,
  `author_role_id` VARCHAR(64) NOT NULL DEFAULT 'membre',
  `content` TEXT NOT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_social_replies_post` (`post_id`, `id`),
  CONSTRAINT `chk_social_reply_author` CHECK (`author_type` IN ('user', 'admin')),
  CONSTRAINT `fk_social_replies_post` FOREIGN KEY (`post_id`) REFERENCES `social_posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
