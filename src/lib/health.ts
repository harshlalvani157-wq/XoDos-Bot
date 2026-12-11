import { createServer, type Server } from 'node:http';

export interface HealthServerHandle {
    server: Server;
    port: number;
    close: () => Promise<void>;
}

export function startHealthServer(
    getReady: () => boolean,
    options?: { port?: number; host?: string }
): Promise<HealthServerHandle> {
    const port = options?.port ?? (Number(process.env.PORT) || 7860);
    const host = options?.host ?? '0.0.0.0';

    const server = createServer((req, res) => {
        const urlPath = (req.url ?? '/').split('?')[0];
        if (req.method === 'GET' && (urlPath === '/' || urlPath === '/health')) {
            const body = JSON.stringify({
                status: 'ok',
                bot: 'XoDos',
                ready: getReady(),
                uptime: Math.floor(process.uptime())
            });
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(body);
            return;
        }

        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not Found' }));
    });

    return new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(port, host, () => {
            const addr = server.address();
            const actualPort = typeof addr === 'object' && addr ? addr.port : port;
            console.log(`[health] Listening on http://${host}:${actualPort} (/ and /health)`);
            resolve({
                server,
                port: actualPort,
                close: () =>
                    new Promise<void>((resClose) => {
                        server.close(() => resClose());
                    })
            });
        });
    });
}
