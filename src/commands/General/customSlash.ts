import { ApplyOptions } from '@sapphire/decorators';
import { Command } from '@sapphire/framework';
import { MessageFlags, type ChatInputCommandInteraction } from 'discord.js';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

export interface CustomSlashOptionChoice {
    name: string;
    value: string;
    reply: string | string[];
}

export interface CustomSlashCommand {
    name: string;
    description: string;
    reply: string | string[];
    ephemeral?: boolean;
    optionName?: string;
    optionDescription?: string;
    choices?: CustomSlashOptionChoice[];
}

const SLASH_NAME_REGEX = /^[\p{Ll}\p{N}_-]{1,32}$/u;

function formatReplyText(reply: string | string[]): string {
    return Array.isArray(reply) ? reply.join('\n') : reply;
}

async function loadCustomSlashCommands(): Promise<CustomSlashCommand[]> {
    if (!existsSync('data/slash-commands.json')) {
        return [];
    }

    const raw = await readFile('data/slash-commands.json', 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((entry): entry is CustomSlashCommand => {
        if (!entry || typeof entry !== 'object') return false;
        const item = entry as Partial<CustomSlashCommand>;
        return (
            typeof item.name === 'string' &&
            SLASH_NAME_REGEX.test(item.name) &&
            typeof item.description === 'string' &&
            item.description.length > 0 &&
            (typeof item.reply === 'string' || Array.isArray(item.reply))
        );
    });
}

const customCommands = await loadCustomSlashCommands();
const commandMap = new Map(customCommands.map((cmd) => [cmd.name, cmd]));

@ApplyOptions<Command.Options>({
    name: 'custom-slash',
    description: 'Dynamic custom slash commands loaded from data/slash-commands.json',
    enabled: customCommands.length > 0
})
export class CustomSlashCommands extends Command {
    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        const cmd = commandMap.get(interaction.commandName);
        if (!cmd) return;

        let rawReply = cmd.reply;
        if (cmd.choices?.length) {
            const optName = cmd.optionName || 'option';
            const selected = interaction.options.getString(optName);
            const matched = selected ? cmd.choices.find((c) => c.value === selected) : undefined;
            if (matched) rawReply = matched.reply;
        }

        return interaction.reply({
            content: formatReplyText(rawReply),
            ...(cmd.ephemeral ? { flags: MessageFlags.Ephemeral } : {})
        });
    }

    public override registerApplicationCommands(registry: Command.Registry) {
        for (const cmd of customCommands) {
            registry.registerChatInputCommand((builder) => {
                builder
                    .setName(cmd.name)
                    .setDescription(cmd.description.slice(0, 100));

                if (cmd.choices?.length) {
                    const optName = (cmd.optionName || 'option').slice(0, 32);
                    const optDesc = (cmd.optionDescription || 'Choose an option').slice(0, 100);
                    builder.addStringOption((option) =>
                        option
                            .setName(optName)
                            .setDescription(optDesc)
                            .setRequired(false)
                            .addChoices(
                                ...cmd.choices!.slice(0, 25).map((c) => ({
                                    name: c.name.slice(0, 100),
                                    value: c.value.slice(0, 100)
                                }))
                            )
                    );
                }

                return builder;
            });
        }
    }
}
