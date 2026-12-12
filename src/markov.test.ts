import { beforeEach, expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import type { Client, Message } from "discord.js";

// Always use an isolated database, including when the local .env is loaded.
process.env.DB_FILENAME = ":memory:";
process.env.DISCORD_BOT_TOKEN = "test";
const { db } = await import("./db");
const {
    guildsTable,
    usersTable,
    messagesTable,
    markov4Table,
    markov4PrefixTable,
} = await import("./db/schema");
const { addMessageToMarkov4 } = await import("./train");
const { generateSentence, CannotExtrapolate } = await import("./predict");
const { register } = await import("./commands");

let onInteraction: (interaction: unknown) => Promise<void>;
await register({
    application: { commands: { set: async () => {} } },
    on: (_event: string, handler: typeof onInteraction) => {
        onInteraction = handler;
    },
} as unknown as Client<true>);

function message(
    id: string,
    authorId = "1",
    content = "hello there friend",
    bot = false,
) {
    db.insert(messagesTable)
        .values({
            messageId: id,
            userId: authorId,
            guildId: "10",
            channelId: "20",
            timestamp: new Date().toISOString(),
            content,
        })
        .run();
    return { id, content, author: { id: authorId, bot } } as Message;
}

async function toggleOptOut() {
    let response = "";
    await onInteraction({
        commandName: "opt-out",
        user: { id: "1" },
        isChatInputCommand: () => true,
        reply: async ({ content }: { content: string }) => {
            response = content;
        },
    });
    return response;
}

beforeEach(() => {
    db.delete(markov4Table).run();
    db.delete(markov4PrefixTable).run();
    db.delete(messagesTable).run();
    db.delete(usersTable).run();
    db.delete(guildsTable).run();
    db.insert(guildsTable).values({ guildId: "10" }).run();
    db.insert(usersTable)
        .values([
            { userId: "1", username: "one" },
            { userId: "2", username: "two" },
        ])
        .run();
});

test("opted-out messages create neither transitions nor prefixes; opt-in resumes training", async () => {
    expect(await toggleOptOut()).toBe("You are now opted out.");
    await addMessageToMarkov4(message("100"));
    expect(db.select().from(markov4Table).all()).toHaveLength(0);
    expect(db.select().from(markov4PrefixTable).all()).toHaveLength(0);
    expect(db.select().from(messagesTable).all()).toHaveLength(1);
    expect(await toggleOptOut()).toBe("You are now opted in.");
    expect(db.select().from(markov4Table).all()).toHaveLength(0);
    await db.transaction(
        async (tx) => await addMessageToMarkov4(message("101"), tx),
    );
    expect(db.select().from(markov4Table).all().length).toBeGreaterThan(0);
    expect((await generateSentence("hello there ", "10", "1")).sentence).toBe(
        "hello there friend",
    );
});

test("opting out preserves existing transitions and generation while skipping new training", async () => {
    await addMessageToMarkov4(message("100"));
    await addMessageToMarkov4(message("101", "2", "goodbye my friend"));
    const previousRows = db.select().from(markov4Table).all();
    expect(await toggleOptOut()).toBe("You are now opted out.");
    expect(db.select().from(markov4Table).all()).toEqual(previousRows);
    expect(db.select().from(messagesTable).all()).toHaveLength(2);
    expect((await generateSentence("hello there ", "10", "1")).sentence).toBe(
        "hello there friend",
    );
    expect(
        (await generateSentence("goodbye my ", "10", "2", "20")).sentence,
    ).toBe("goodbye my friend");
    await expect(generateSentence("", "11")).rejects.toBeInstanceOf(
        CannotExtrapolate,
    );
    await expect(
        generateSentence("", "10", undefined, "21"),
    ).rejects.toBeInstanceOf(CannotExtrapolate);
    // An edit or import attempted during opt-out must also be skipped.
    await addMessageToMarkov4(message("102"));
    expect(
        db
            .select()
            .from(markov4Table)
            .where(eq(markov4Table.messageId, "102"))
            .all(),
    ).toHaveLength(0);
});

test("bots and empty messages remain excluded", async () => {
    await addMessageToMarkov4(message("100", "1", "hello", true));
    await addMessageToMarkov4(message("101", "1", "  "));
    expect(db.select().from(markov4Table).all()).toHaveLength(0);
    expect(db.select().from(markov4PrefixTable).all()).toHaveLength(0);
});

test("migration preserves all existing Markov entries", async () => {
    await addMessageToMarkov4(message("100"));
    await addMessageToMarkov4(message("101", "2", "goodbye my friend"));
    db.update(usersTable)
        .set({ optedOut: true })
        .where(eq(usersTable.userId, "1"))
        .run();
    const previousRows = db.select().from(markov4Table).all();
    const migration = await Bun.file("drizzle/0005_narrow_warpath.sql").text();
    // This database has already applied the migration on startup; recreate the old view.
    db.$client.exec("CREATE VIEW messages_view AS SELECT * FROM messages");
    db.$client.exec(migration);
    expect(db.select().from(markov4Table).all()).toEqual(previousRows);
    expect((await generateSentence("goodbye my ", "10")).sentence).toBe(
        "goodbye my friend",
    );
});
