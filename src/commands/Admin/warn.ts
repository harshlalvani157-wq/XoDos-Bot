import { ApplyOptions } from '@sapphire/decorators';
import { Args, Command } from '@sapphire/framework';
import { reply } from '@sapphire/plugin-editable-commands';
import { EmbedBuilder, type ChatInputCommandInteraction, type Message, type User } from 'discord.js';

@ApplyOptions<Command.Options>({
    description: 'Warn a user with an optional reason',
    runIn: ['GUILD_TEXT'],
    requiredUserPermissions: ['ModerateMembers']
})
export class WarnCommand extends Command {
    public override async messageRun(message: Message, args: Args) {
        const target = await args.pick('user');
        const reason = await args.rest('string').catch(() => null);

        const payload = this.buildWarnPayload(target, message.author, reason);
        return reply(message, payload);
    }

    public override async chatInputRun(interaction: ChatInputCommandInteraction) {
        const target = interaction.options.getUser('user', true);
        const reason = interaction.options.getString('reason')?.trim() || null;

        const payload = this.buildWarnPayload(target, interaction.user, reason);
        return interaction.reply(payload);
    }

    private buildWarnPayload(target: User, moderator: User, reason: string | null) {
        const embed = new EmbedBuilder()
            .setColor(0xFFA500)
            .setTitle('⚠️ Member Warned')
            .setThumbnail(target.displayAvatarURL())
            .addFields(
                { name: 'User', value: `<@${target.id}> (\`${target.tag}\`)`, inline: true },
                { name: 'Moderator', value: `<@${moderator.id}>`, inline: true }
            )
            .setFooter({ text: `User ID: ${target.id}` })
            .setTimestamp();

        if (reason) {
            embed.addFields({ name: 'Reason', value: reason.slice(0, 1024), inline: false });
        }

        return {
            content: `<@${target.id}>`,
            embeds: [embed]
        };
    }

    public override registerApplicationCommands(registry: Command.Registry) {
        registry.registerChatInputCommand((builder) =>
            builder
                .setName(this.name)
                .setDescription(this.description)
                .addUserOption((option) =>
                    option
                        .setName('user')
                        .setDescription('The member to warn')
                        .setRequired(true)
                )
                .addStringOption((option) =>
                    option
                        .setName('reason')
                        .setDescription('Optional reason for the warning')
                        .setRequired(false)
                )
        );
    }
}
