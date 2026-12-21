import { Args, Command } from '@sapphire/framework';
import { ApplyOptions } from '@sapphire/decorators';
import {
    ActionRowBuilder,
    AutocompleteInteraction,
    ButtonBuilder,
    ButtonStyle,
    EmbedBuilder,
    type APIEmbedField,
    type ChatInputCommandInteraction,
    type Message
} from 'discord.js';
import { findPackage, getPackageIndex, getRepoChoices } from '#lib/pkg';

const repoChoices = await getRepoChoices();
import { closest } from 'fastest-levenshtein';
import { getBytes } from '#lib/utils';
import { send } from '@sapphire/plugin-editable-commands';

function truncate(text: string, max: number): string {
    if (text.length <= max) return text;
    return `${text.slice(0, max - 3)}...`;
}

@ApplyOptions<Command.Options>({
    description: 'Shows information about a XoDos package',
    aliases: ['apt', 'package']
})
export class PackageCommand extends Command {
    public override async messageRun(message: Message<true>, args: Args) {
        const name = await args.pick('string');
        const repo = args.finished ? undefined : await args.pick('string');

        const payload = await this.buildReply(name, repo);
        const messageReference = message.reference?.messageId ?? message.id;

        return send(message, {
            ...payload,
            reply: { messageReference },
            allowedMentions: { repliedUser: true }
        });
    }

    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        const name = interaction.options.getString('name', true);
        const repo = interaction.options.getString('repo') ?? undefined;

        await interaction.deferReply();
        const payload = await this.buildReply(name, repo);
        return interaction.editReply(payload);
    }

    public override async autocompleteRun(interaction: AutocompleteInteraction) {
        const focused = interaction.options.getFocused(true);
        if (focused.name !== 'name') return;

        const query = focused.value.toLowerCase().trim();
        const index = await getPackageIndex().catch(() => null);
        if (!index) {
            await interaction.respond([]);
            return;
        }

        const startsWith: string[] = [];
        const includes: string[] = [];

        for (const name of index.allNames) {
            const lower = name.toLowerCase();
            if (!query || lower.startsWith(query)) {
                startsWith.push(name);
            } else if (lower.includes(query)) {
                includes.push(name);
            }
            if (startsWith.length >= 25) break;
        }

        const results = [...startsWith, ...includes].slice(0, 25);
        await interaction.respond(results.map((name) => ({ name, value: name })));
    }

    private async buildReply(name: string, repoFilter?: string) {
        const matches = await findPackage(name, repoFilter);

        if (!matches.length) {
            const index = await getPackageIndex();
            const maybe = index.allNames.length ? closest(name.toLowerCase(), index.allNames) : null;
            const suggestion = maybe ? ` Did you mean \`${maybe}\`?` : '';
            throw `Package \`${name}\` not found${repoFilter ? ` in repo \`${repoFilter}\`` : ''}.${suggestion}`;
        }

        const info = matches[0]!;
        const otherRepos = matches.slice(1).map((m) => m.repo);

        const fields: APIEmbedField[] = [
            { name: 'Version', value: info.version, inline: true },
            { name: 'Size', value: getBytes(info.size), inline: true },
            { name: 'Repo', value: info.repo, inline: true },
            { name: 'Depends', value: truncate(info.depends || 'None', 1024), inline: true },
            { name: 'Homepage', value: truncate(info.homepage || 'None', 1024), inline: true },
            { name: 'Install', value: `\`pkg install ${info.name}\``, inline: false }
        ];

        if (otherRepos.length > 0) {
            fields.push({
                name: 'Also available in',
                value: otherRepos.join(', '),
                inline: false
            });
        }

        const embed = new EmbedBuilder()
            .setColor(0x5865F2)
            .setTitle(info.name)
            .setDescription(truncate(info.description, 4096))
            .addFields(...fields)
            .setFooter({ text: 'XoDos Packages' });

        const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
            new ButtonBuilder()
                .setLabel('Download .deb')
                .setStyle(ButtonStyle.Link)
                .setURL(info.downloadUrl)
        );

        return { embeds: [embed], components: [row] };
    }

    public override registerApplicationCommands(registry: Command.Registry) {
        registry.registerChatInputCommand((builder) =>
            builder
                .setName(this.name)
                .setDescription(this.description)
                .addStringOption((option) =>
                    option
                        .setName('name')
                        .setDescription('The package name to look up')
                        .setRequired(true)
                        .setAutocomplete(true)
                )
                .addStringOption((option) =>
                    option
                        .setName('repo')
                        .setDescription('Optional repository filter')
                        .setRequired(false)
                        .addChoices(...repoChoices)
                )
        );
    }
}
