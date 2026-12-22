// Visor SQL EnergyPlus — acceso a archivos en la versión de escritorio.
// La ventana lee los archivos directamente del disco, en bloques, mediante el protocolo interno
// visor-file:// (streaming). Por IPC solo viajan la ruta, el nombre y el tamaño: así un SQL de
// varios GB no se copia entre procesos (antes cada copia por IPC podía agotar la memoria).
const { protocol, net, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const SCHEME = 'visor-file';
const DATA_EXT = /\.(sql|db|sqlite|sqlite3|epw|csv)$/i;

function isFile(p) { try { return fs.statSync(p).isFile(); } catch (e) { return false; } }

// Ruta → { path, name, size }; solo archivos de resultados o clima existentes
function fileInfo(p) {
    const full = path.resolve(String(p || ''));
    if (!DATA_EXT.test(full)) throw new Error('Tipo de archivo no admitido');
    if (!isFile(full)) throw new Error('No se encontró el archivo: ' + full);
    return { path: full, name: path.basename(full), size: fs.statSync(full).size };
}

// Debe llamarse antes de app.whenReady()
function registerScheme() {
    protocol.registerSchemesAsPrivileged([{
        scheme: SCHEME,
        privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
    }]);
}

// Después de app.whenReady()
function setupFileAccess() {
    protocol.handle(SCHEME, async req => {
        let info;
        try { info = fileInfo(new URL(req.url).searchParams.get('p')); }
        catch (e) { return new Response(String(e.message || e), { status: 404, headers: { 'Access-Control-Allow-Origin': '*' } }); }
        const r = await net.fetch(pathToFileURL(info.path).toString());
        return new Response(r.body, { status: 200, headers: {
            'Content-Type': 'application/octet-stream', 'Content-Length': String(info.size), 'Access-Control-Allow-Origin': '*' } });
    });
    ipcMain.handle('stat-file', (_e, p) => fileInfo(p));
}

module.exports = { SCHEME, DATA_EXT, isFile, fileInfo, registerScheme, setupFileAccess };
