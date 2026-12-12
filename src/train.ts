import { traceQuery } from "@/db/trace";
import { type Message } from "discord.js";
import { Tokenizr } from "tokenizr";
import { markov4PrefixTable, markov4Table, usersTable } from "./db/schema";
import { db } from "./db";
import { eq } from "drizzle-orm";

enum Tokens {
    Space = "space",
    Punctuation = "punctuation",
    Word = "word",
    Eof = "EOF",
}

export function* tokenize(message: string) {
    const lexer = new Tokenizr();
    lexer.rule(/\p{Separator}+/u, (ctx) => {
        ctx.accept(Tokens.Space);
    });
    lexer.rule(/[\p{Punctuation}\p{Symbol}]/u, (ctx) => {
        ctx.accept(Tokens.Punctuation);
    });
    lexer.rule(/[^\p{Punctuation}\p{Symbol}\p{Separator}]+/u, (ctx) => {
        ctx.accept(Tokens.Word);
    });
    lexer.input(message);
    while (true) {
        const token = lexer.token()!;
        if (token.type === Tokens.Eof) {
            return token.text;
        } else {
            yield token.text;
        }
    }
}

async function getOrCreatePrefixId(
    word1: string | null,
    word2: string | null,
    word3: string | null,
    word4: string | null,
    transaction?: Parameters<Parameters<typeof db.transaction>[0]>[0],
): Promise<number> {
    const result = await traceQuery(
        (transaction ?? db)
            .insert(markov4PrefixTable)
            .values({ word1, word2, word3, word4 })
            .onConflictDoUpdate({
                target: [
                    markov4PrefixTable.word1,
                    markov4PrefixTable.word2,
                    markov4PrefixTable.word3,
                    markov4PrefixTable.word4,
                ],
                set: { prefixId: markov4PrefixTable.prefixId },
            })
            .returning({ prefixId: markov4PrefixTable.prefixId }),
    );
    if (result.length !== 1)
        throw new Error("Expected one matching prefix row");
    return result[0]!.prefixId;
}

async function insertMarkovRow(
    messageId: string,
    word5: string | null,
    prefixId: number,
    nextPrefixId: number | null,
    transaction?: Parameters<Parameters<typeof db.transaction>[0]>[0],
) {
    await traceQuery(
        (transaction ?? db).insert(markov4Table).values({
            messageId,
            word5,
            prefixId,
            nextPrefixId,
        }),
    );
}

export async function addMessageToMarkov4(
    message: Message,
    transaction?: Parameters<Parameters<typeof db.transaction>[0]>[0],
) {
    if (message.author.bot || message.content.trim().length === 0) {
        return;
    }
    const user = await traceQuery(
        (transaction ?? db)
            .select({ optedOut: usersTable.optedOut })
            .from(usersTable)
            .where(eq(usersTable.userId, message.author.id)),
    );
    if (user[0]?.optedOut) return;

    const prefix: (string | null)[] = [null, null, null, null];
    for (const token of tokenize(message.content)) {
        const prefixId = await getOrCreatePrefixId(
            prefix[0]!,
            prefix[1]!,
            prefix[2]!,
            prefix[3]!,
        );
        const nextPrefixId = await getOrCreatePrefixId(
            prefix[1]!,
            prefix[2]!,
            prefix[3]!,
            token,
        );
        await insertMarkovRow(message.id, token, prefixId, nextPrefixId);
        prefix.shift();
        prefix.push(token);
    }
    const prefixId = await getOrCreatePrefixId(
        prefix[0]!,
        prefix[1]!,
        prefix[2]!,
        prefix[3]!,
    );
    await insertMarkovRow(message.id, null, prefixId, null);
}
