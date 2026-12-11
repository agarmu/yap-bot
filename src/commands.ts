import { traceQuery } from "@/db/trace";
import {
    ApplicationCommandType,
    ChatInputCommandInteraction,
    ContextMenuCommandBuilder,
    ContextMenuCommandInteraction,
    Events,
    InteractionContextType,
    MessageFlags,
    messageLink,
    SlashCommandBuilder,
    type Client,
    type SlashCommandOptionsOnlyBuilder,
} from "discord.js";
import { handleImport } from "./import";
import { generateSentence, type CitedMessage } from "./predict";
import { db } from "./db";
import { usersTable } from "./db/schema";
import { eq, not } from "drizzle-orm";

const imitateCommand = new SlashCommandBuilder()
    .setName("imitate")
    .setDescription("Generate non-AI slop")
    .setContexts(InteractionContextType.Guild)
    .addUserOption((option) =>
        option
            .setName("user")
            .setDescription("User to imitate")
            .setRequired(false),
    )
    .addChannelOption((option) =>
        option
            .setName("channel")
            .setDescription("Channel to limit training data to")
            .setRequired(false),
    )
    .addStringOption((option) =>
        option
            .setName("prompt")
            .setDescription("Prompt to extend")
            .setRequired(false),
    );

const optOutCommand = new SlashCommandBuilder()
    .setName("opt-out")
    .setDescription("Toggle opting out of being imitated")
    .setContexts(InteractionContextType.Guild);

const importHistoryCommand = new SlashCommandBuilder()
    .setName("import-history")
    .setDescription("Import historical messages for training")
    .setContexts(InteractionContextType.Guild)
    .addChannelOption((option) =>
        option
            .setName("channel")
            .setDescription(
                "Specific channel to import. If omitted, imports all public channels.",
            )
            .setRequired(false),
    )
    .addBooleanOption((option) =>
        option
            .setName("resume")
            .setDescription(
                "Resume from oldest message in database instead of starting from now (default: true)",
            )
            .setRequired(false),
    );

const citeCommand = new ContextMenuCommandBuilder()
    .setType(ApplicationCommandType.Message)
    .setName("Cite");

type SlashCommandHandler = (
    interaction: ChatInputCommandInteraction,
) => Promise<void>;
const slashCommands: {
    definition: SlashCommandBuilder | SlashCommandOptionsOnlyBuilder;
    handler: SlashCommandHandler;
}[] = [
    { definition: imitateCommand, handler: handleImitateCommand },
    { definition: optOutCommand, handler: handleOptOutCommand },
    { definition: importHistoryCommand, handler: handleImportHistoryCommand },
];

type ContextMenuCommandHandler = (
    interaction: ContextMenuCommandInteraction,
) => Promise<void>;
const contextMenuCommands: {
    definition: ContextMenuCommandBuilder;
    handler: ContextMenuCommandHandler;
}[] = [{ definition: citeCommand, handler: handleCiteCommand }];

export async function register(client: Client<true>) {
    const definitions = [...slashCommands, ...contextMenuCommands].map(
        (cmd) => cmd.definition,
    );
    await client.application.commands.set(definitions);
    console.log("Registered commands globally");

    client.on(Events.InteractionCreate, async (interaction) => {
        if (!(
            interaction.isChatInputCommand() ||
            interaction.isContextMenuCommand()
        ))
            return;

        try {
            if (interaction.isChatInputCommand()) {
                const command = slashCommands.find(
                    ({ definition }) =>
                        definition.name === interaction.commandName,
                );
                if (!command) throw new Error("unknown command");
                await command.handler(interaction);
            } else {
                const command = contextMenuCommands.find(
                    ({ definition }) =>
                        definition.name === interaction.commandName,
                );
                if (!command) throw new Error("unknown command");
                await command.handler(interaction);
            }
        } catch (error) {
            // Avoid logging DiscordAPIError objects; they include interaction tokens.
            const message =
                error instanceof Error ? error.message : String(error);
            const code =
                error && typeof error === "object" && "code" in error
                    ? error.code
                    : undefined;
            console.error("Command failed", {
                command: interaction.commandName,
                interactionId: interaction.id,
                message,
                code,
            });

            const content = `⚠️ Error: ${message}`.slice(0, 2000);
            try {
                if (interaction.deferred && !interaction.replied) {
                    await interaction.editReply({
                        content,
                        allowedMentions: { parse: [] },
                    });
                } else if (interaction.replied) {
                    await interaction.followUp({
                        content,
                        flags: MessageFlags.Ephemeral,
                        allowedMentions: { parse: [] },
                    });
                } else {
                    await interaction.reply({
                        content,
                        flags: MessageFlags.Ephemeral,
                        allowedMentions: { parse: [] },
                    });
                }
            } catch (responseError) {
                console.error("Failed to send command error response", {
                    command: interaction.commandName,
                    interactionId: interaction.id,
                    message:
                        responseError instanceof Error
                            ? responseError.message
                            : String(responseError),
                });
            }
        }
    });
}

async function handleImitateCommand(interaction: ChatInputCommandInteraction) {
    console.debug("/imitate triggered", { user: interaction.user.id });
    await interaction.deferReply();
    const user = interaction.options.getUser("user");
    const channel = interaction.options.getChannel("channel");
    const prefix = interaction.options.getString("prompt") ?? "";
    const generated = await generateSentence(
        prefix,
        interaction.guildId!,
        user?.id,
        channel?.id,
    );
    const response = await interaction.editReply({
        content: generated.sentence,
        allowedMentions: { parse: [] },
    });
    logCitations(response.id, generated.citedMessages);
}

async function handleOptOutCommand(interaction: ChatInputCommandInteraction) {
    const result = await traceQuery(
        db
            .update(usersTable)
            .set({ optedOut: not(usersTable.optedOut) })
            .where(eq(usersTable.userId, interaction.user.id))
            .returning({ optedOut: usersTable.optedOut }),
    );
    const newValue = result[0]?.optedOut;
    if (newValue === undefined) {
        throw new Error("No rows updated");
    }
    console.log("User change opt-in status", {
        userId: interaction.user.id,
        optedOut: newValue,
    });
    await interaction.reply({
        content: `You are now opted ${newValue ? "out" : "in"}.`,
        flags: MessageFlags.Ephemeral,
    });
}

async function handleImportHistoryCommand(
    interaction: ChatInputCommandInteraction,
) {
    const channel = interaction.options.getChannel("channel");
    const resume = interaction.options.getBoolean("resume") ?? true;
    await handleImport(interaction, channel?.id ?? null, resume);
}

const MAX_CITATIONS = 100;
const citations = new Map<string, CitedMessage[]>();

function logCitations(messageId: string, citedMessages: CitedMessage[]) {
    if (citations.size >= MAX_CITATIONS) {
        const oldest = citations.keys().next().value!;
        citations.delete(oldest);
    }
    citations.set(messageId, citedMessages);
}

async function handleCiteCommand(interaction: ContextMenuCommandInteraction) {
    if (!interaction.isMessageContextMenuCommand())
        throw new Error("borken :(");
    if (interaction.targetMessage.author.id !== interaction.client.user.id)
        throw new Error("I can only site messages sent by me");
    const messageId = interaction.targetMessage.id;
    const citation = citations.get(messageId);
    if (citation === undefined) throw new Error("Message is too old");
    const list = citation
        .map(
            ({ guildId, channelId, messageId, token }) =>
                `- ${token}: ${messageLink(channelId, messageId, guildId)}`,
        )
        .join("\n");
    await interaction.reply({
        content: `Cited ${citation.length} messages:\n${list}`,
    });
}
