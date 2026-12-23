import 'dotenv/config';
import '@sapphire/plugin-editable-commands/register';

import { ApplicationCommandRegistries, container, RegisterBehavior, SapphireClient } from '@sapphire/framework';
import { GatewayIntentBits } from 'discord.js';
import { readTagsFile } from '#lib/tags';
import { startHealthServer } from '#lib/health';
import { closeDatabase, runMigrations } from '#lib/db';

const TOKEN = process.env.TOKEN?.trim();
if (!TOKEN) {
    console.error('Error: TOKEN environment variable is not set. Please add your Discord bot token to .env.');
    process.exit(1);
}

// 1. Ensure DB directory exists and run migrations automatically
try {
    runMigrations();
} catch (err) {
    console.error(`Error: Database migration failed (${err instanceof Error ? err.message : String(err)}).`);
    process.exit(1);
}

// 2. Start health check HTTP server
const healthServer = await startHealthServer(() => client.isReady());

// 3. Initialize and start Discord bot
ApplicationCommandRegistries.setDefaultBehaviorWhenNotIdentical(RegisterBehavior.BulkOverwrite);

const client = new SapphireClient({
    defaultPrefix: process.env.PREFIX || '!',
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
    ],
    loadMessageCommandListeners: true,
    allowedMentions: {
        parse: ['users'],
        repliedUser: false
    },
    typing: true
});

container.tags = await readTagsFile();

let shuttingDown = false;
async function handleShutdown(signal: string): Promise<void> {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[shutdown] Received ${signal}, shutting down...`);

    await client.destroy().catch(() => null);
    await healthServer.close().catch(() => null);
    closeDatabase();
    process.exit(0);
}

process.once('SIGTERM', () => {
    void handleShutdown('SIGTERM');
});
process.once('SIGINT', () => {
    void handleShutdown('SIGINT');
});

try {
    await client.login(TOKEN);
} catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Error: Failed to log in to Discord (${message}). Please check your TOKEN in .env.`);
    await healthServer.close().catch(() => null);
    closeDatabase();
    process.exit(1);
}
