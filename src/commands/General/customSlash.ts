import { ApplyOptions } from '@sapphire/decorators';
import { Command } from '@sapphire/framework';
import { MessageFlags, type ChatInputCommandInteraction } from 'discord.js';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';

export interface CustomSlashCommand {
    name: string;
    description: string;
    reply: string | string[];
    ephemeral?: boolean;
}

const SLASH_NAME_REGEX = /^[\p{Ll}\p{N}_-]{1,32}$/u;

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

        const content = Array.isArray(cmd.reply) ? cmd.reply.join('\n') : cmd.reply;
        return interaction.reply({
            content,
            ...(cmd.ephemeral ? { flags: MessageFlags.Ephemeral } : {})
        });
    }

    public override registerApplicationCommands(registry: Command.Registry) {
        for (const cmd of customCommands) {
            registry.registerChatInputCommand((builder) =>
                builder
                    .setName(cmd.name)
                    .setDescription(cmd.description.slice(0, 100))
            );
        }
    }
}
