/**
 * Tsubasa (Yamabiko / Mihomo Alpha) 配置转换为 URL
 * 支持：look/sni、obfs、fec、harq、fec-target、paths、hop、max-rate、window、dialer-proxy
 */
export function convertTsubasaToUrl(proxy) {
    try {
        if (!proxy.server || !proxy.port || !proxy.password) {
            return null;
        }

        const rawServer = String(proxy.server).trim().replace(/^\[|\]$/g, '');
        const uriServer = rawServer.includes(':') ? `[${rawServer}]` : rawServer;
        const rawPassword = String(proxy.password);
        const encodedPassword = rawPassword.includes(':')
            ? rawPassword.split(':', 2).map(encodeURIComponent).join(':')
            : encodeURIComponent(rawPassword);
        const safePort = Number.isInteger(Number(proxy.port)) ? Number(proxy.port) : 15300;

        const params = new URLSearchParams();
        const look = proxy.look !== undefined ? String(proxy.look).trim().toLowerCase() : '';
        const lookName =
            proxy['look-name'] !== undefined
                ? String(proxy['look-name']).trim()
                : proxy.sni !== undefined
                  ? String(proxy.sni).trim()
                  : '';
        const obfsEnabled = proxy.obfs === true || proxy.obfs === 'true' || proxy.obfs === 1;
        const obfsPrefix =
            proxy['obfs-prefix'] !== undefined ? String(proxy['obfs-prefix']).trim() : '';

        if (look === 'quic') {
            params.set('look', 'quic');
            if (lookName) params.set('sni', lookName);
        } else if (obfsEnabled) {
            params.set('obfs', obfsPrefix || 'tls');
        } else if (look) {
            params.set('look', look);
            if (lookName) params.set('sni', lookName);
        } else if (lookName) {
            params.set('sni', lookName);
        }

        if (proxy.fec === false) params.set('fec', '0');
        if (proxy.harq === false) params.set('harq', '0');
        if (
            proxy['fec-target'] !== undefined &&
            proxy['fec-target'] !== null &&
            proxy['fec-target'] !== ''
        ) {
            params.set('fec-target', String(proxy['fec-target']));
        }
        if (proxy.paths !== undefined && proxy.paths !== null && proxy.paths !== '') {
            params.set('paths', String(proxy.paths));
        }
        if (proxy.hop) params.set('hop', String(proxy.hop));
        if (proxy['max-rate']) params.set('max-rate', String(proxy['max-rate']));
        if (proxy.window) params.set('window', String(proxy.window));
        if (proxy['dialer-proxy']) params.set('dp', String(proxy['dialer-proxy']));

        let url = `tsubasa://${encodedPassword}@${uriServer}:${safePort}`;
        const paramsStr = params.toString();
        if (paramsStr) {
            url += `?${paramsStr}`;
        }
        if (proxy.name) {
            url += `#${encodeURIComponent(proxy.name)}`;
        }
        return url;
    } catch (e) {
        console.error('Tsubasa转换失败:', e);
        return null;
    }
}
