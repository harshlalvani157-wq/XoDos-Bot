import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { parseDebianControl, parsePackagesIndex } from '../dist/lib/pkg.js';
import { startHealthServer } from '../dist/lib/health.js';
import { closeDatabase, db, runMigrations } from '../dist/lib/db.js';
import { users } from '../dist/lib/db/schema.js';

test('Packages parser parses Debian control format with continuation lines', () => {
    const sample = [
        'Package: neovim',
        'Version: 0.10.2',
        'Architecture: aarch64',
        'Maintainer: XoDos',
        'Depends: libuv, luajit',
        'Homepage: https://neovim.io',
        'Filename: pool/main/n/neovim/neovim_0.10.2_aarch64.deb',
        'Size: 5242880',
        'Description: Vim-fork focused on extensibility and usability',
        ' Neovim is a project that seeks to aggressively refactor Vim.',
        ' .',
        ' Second paragraph.',
        '',
        'Package: git',
        'Version: 2.47.0',
        'Filename: pool/main/g/git/git_2.47.0_aarch64.deb',
        'Size: 4194304',
        'Description: Fast, scalable, distributed revision control system',
        ''
    ].join('\n');

    const entries = parseDebianControl(sample);
    assert.equal(entries.length, 2);
    assert.equal(entries[0].get('Package'), 'neovim');
    assert.match(entries[0].get('Description'), /Second paragraph\./);

    const parsed = parsePackagesIndex(sample, {
        baseUrl: 'https://huggingface.co/datasets/XoDosapp/xodos2-packages/resolve/main',
        repoName: 'xodos-main',
        folder: 'xodos-main',
        component: 'main'
    });
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].downloadUrl, 'https://huggingface.co/datasets/XoDosapp/xodos2-packages/resolve/main/xodos-main/pool/main/n/neovim/neovim_0.10.2_aarch64.deb');
    assert.equal(parsed[1].name, 'git');
});

test('Health server responds 200 JSON on / and /health', async () => {
    const handle = await startHealthServer(() => true, { port: 0, host: '127.0.0.1' });
    try {
        for (const path of ['/', '/health']) {
            const res = await fetch(`http://127.0.0.1:${handle.port}${path}`);
            assert.equal(res.status, 200);
            const data = await res.json();
            assert.equal(data.status, 'ok');
            assert.equal(data.bot, 'XoDos');
            assert.equal(data.ready, true);
            assert.equal(typeof data.uptime, 'number');
        }
    } finally {
        await handle.close();
    }
});

test('Database auto-creates directory and runs migrations on startup', () => {
    const prevDb = process.env.DB_FILE_NAME;
    const tmpDir = mkdtempSync(join(tmpdir(), 'xodos-test-'));
    const testDbPath = join(tmpDir, 'nested', 'db.sqlite');
    process.env.DB_FILE_NAME = testDbPath;

    try {
        runMigrations();
        assert.equal(existsSync(testDbPath), true);

        db.insert(users).values({ id: '123456', points: 42 }).run();
        const rows = db.select().from(users).all();
        assert.equal(rows.length, 1);
        assert.equal(rows[0].points, 42);
    } finally {
        closeDatabase();
        if (prevDb === undefined) delete process.env.DB_FILE_NAME;
        else process.env.DB_FILE_NAME = prevDb;
        rmSync(tmpDir, { recursive: true, force: true });
    }
});
