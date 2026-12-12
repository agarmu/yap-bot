import { eq, getTableColumns, not } from "drizzle-orm";
import {
    sqliteTable,
    text,
    index,
    integer,
    sqliteView,
    unique,
    uniqueIndex,
} from "drizzle-orm/sqlite-core";
import { discordId } from "./discord-id";

export const guildsTable = sqliteTable("guilds", {
    guildId: discordId().primaryKey(),
});

export const usersTable = sqliteTable("users", {
    userId: discordId().primaryKey(),
    username: text().notNull(),
    optedOut: integer({ mode: "boolean" }).default(false).notNull(),
    isBot: integer({ mode: "boolean" }).default(false).notNull(),
});

export const messagesTable = sqliteTable(
    "messages",
    {
        messageId: discordId().primaryKey(),
        userId: discordId().references(() => usersTable.userId),
        guildId: discordId().references(() => guildsTable.guildId),
        channelId: discordId().notNull(),
        timestamp: text().notNull(),
        content: text().notNull(),
    },
    (table) => [
        index("messages_guildId").on(table.guildId),
        index("messages_guildId_userId_idx").on(table.guildId, table.userId),
        index("messages_channelId_idx").on(table.channelId),
    ],
);

export const markov4PrefixTable = sqliteTable(
    "markov4_prefix",
    {
        prefixId: integer().primaryKey(),
        word1: text(),
        word2: text(),
        word3: text(),
        word4: text(),
    },
    (table) => [
        uniqueIndex("idx_markov4_prefix_prefix").on(
            table.word1,
            table.word2,
            table.word3,
            table.word4,
        ),
    ],
);

export const markov4Table = sqliteTable(
    "markov4",
    {
        messageId: discordId()
            .notNull()
            .references(() => messagesTable.messageId),
        prefixId: integer()
            .notNull()
            .references(() => markov4PrefixTable.prefixId),
        nextPrefixId: integer().references(() => markov4PrefixTable.prefixId),
        word5: text(),
    },
    (table) => [
        index("markov4_prefix_idx_covering_messageId").on(
            table.prefixId,
            table.messageId,
        ),
    ],
);

// Messages from users who have not opted out
export const messagesView = sqliteView("messages_view").as((qb) =>
    qb
        .select(getTableColumns(messagesTable))
        .from(messagesTable)
        .innerJoin(usersTable, eq(messagesTable.userId, usersTable.userId))
        .where(not(usersTable.optedOut)),
);
