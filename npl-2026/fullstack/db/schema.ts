import { sqliteTable, text, integer, primaryKey, index } from 'drizzle-orm/sqlite-core';
export const preferences = sqliteTable('preferences', {
  userId: text('user_id').primaryKey(), language: text('language').notNull().default('en'),
  theme: text('theme').notNull().default('dark'), updatedAt: integer('updated_at').notNull(),
});
export const favourites = sqliteTable('favourites', {
  userId: text('user_id').notNull(), teamId: text('team_id').notNull(), createdAt: integer('created_at').notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.teamId] })]);
export const scoreSessions = sqliteTable('score_sessions', {
  id: text('id').primaryKey(), userId: text('user_id').notNull(), document: text('document').notNull(),
  revision: integer('revision').notNull().default(0), createdAt: integer('created_at').notNull(), updatedAt: integer('updated_at').notNull(),
}, (t) => [index('sessions_owner_updated').on(t.userId, t.updatedAt, t.id)]);
export const feedCache = sqliteTable('feed_cache', {
  key: text('key').primaryKey(), payload: text('payload').notNull().default('[]'), lastSuccess: integer('last_success'),
  lastAttempt: integer('last_attempt').notNull().default(0), nextAttempt: integer('next_attempt').notNull().default(0), failed: integer('failed').notNull().default(0),
});
