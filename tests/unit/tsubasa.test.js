import { describe, it, expect } from 'vitest';
import yaml from 'js-yaml';
import { urlToClashProxy, urlsToClashProxies } from '../../functions/utils/url-to-clash.js';
import { convertClashProxyToUrl } from '../../functions/utils/clash-to-url.js';
import { convertClashProxyToUrl as convertFrontendClashProxyToUrl } from '../../src/utils/protocols/clash.js';
import { validateGeneratedUrl } from '../../src/utils/protocols/validator.js';
import { extractValidNodes } from '../../functions/modules/utils/node-parser.js';
import { generateBuiltinClashConfig } from '../../functions/modules/subscription/builtin-clash-generator.js';

describe('Tsubasa (Yamabiko / Mihomo Alpha) 协议支持', () => {
    it('extractValidNodes 应支持明文、Base64 以及 Mihomo YAML 格式的 tsubasa 节点', () => {
        const plain =
            'tsubasa://deadbeefdeadbeefdeadbeefdeadbeef@[2a06:9801:3541::1]:38524?look=quic&sni=www.bing.com&paths=2&hop=5m&max-rate=100&window=auto&fec-target=0.01#US-IPv6';
        expect(extractValidNodes(plain)).toEqual([plain]);

        const b64 = Buffer.from(plain, 'utf8').toString('base64');
        expect(extractValidNodes(b64)).toEqual([plain]);

        const mihomoYaml = yaml.dump({
            proxies: [
                {
                    name: 'US-YAML',
                    type: 'tsubasa',
                    server: '2a06:9801:3541::1',
                    port: 38524,
                    password: 'deadbeefdeadbeefdeadbeefdeadbeef',
                    udp: true,
                    look: 'quic',
                    'look-name': 'www.bing.com',
                    fec: true,
                    harq: true,
                    'fec-target': 0.01,
                    paths: 2,
                    hop: '5m',
                    'max-rate': '100M',
                    window: 'auto',
                },
            ],
        });
        const extractedFromYaml = extractValidNodes(mihomoYaml);
        expect(extractedFromYaml).toHaveLength(1);
        expect(extractedFromYaml[0]).toMatch(/^tsubasa:\/\//);
        expect(extractedFromYaml[0]).toContain('[2a06:9801:3541::1]:38524');
        expect(extractedFromYaml[0]).toContain('look=quic');
        expect(extractedFromYaml[0]).toContain('sni=www.bing.com');
    });

    it('urlToClashProxy 应正确解析 QUIC look + IPv6 + 扩展参数', () => {
        const url =
            'tsubasa://user%3Apass@[2a06:9801:3541::1]:38524?look=quic&sni=www.bing.com&paths=2&hop=5m&max-rate=100&window=auto&fec-target=0.01&dp=Relay#US-IPv6';
        const proxy = urlToClashProxy(url);

        expect(proxy).toEqual({
            name: 'US-IPv6',
            type: 'tsubasa',
            server: '2a06:9801:3541::1',
            port: 38524,
            password: 'user:pass',
            udp: true,
            look: 'quic',
            'look-name': 'www.bing.com',
            fec: true,
            harq: true,
            'fec-target': 0.01,
            paths: 2,
            hop: '5m',
            'max-rate': '100M',
            window: 'auto',
            'dialer-proxy': 'Relay',
        });
    });

    it('urlToClashProxy 应正确解析 obfs=tls 模式与 fec/harq 关闭开关', () => {
        const url =
            'tsubasa://secret123@203.0.113.10:15300?obfs=tls&fec=0&harq=false#OBFS-Node';
        const proxy = urlToClashProxy(url);

        expect(proxy).toEqual({
            name: 'OBFS-Node',
            type: 'tsubasa',
            server: '203.0.113.10',
            port: 15300,
            password: 'secret123',
            udp: true,
            obfs: true,
            'obfs-prefix': 'tls',
            fec: false,
            harq: false,
        });
    });

    it('urlToClashProxy 在缺少 look 和 obfs 但包含 sni 时应默认 look=quic', () => {
        const url = 'tsubasa://secret123@example.com?sni=www.cloudflare.com#DefaultQuic';
        const proxy = urlToClashProxy(url);

        expect(proxy.port).toBe(15300);
        expect(proxy.look).toBe('quic');
        expect(proxy['look-name']).toBe('www.cloudflare.com');
    });

    it('urlsToClashProxies 即使 enableUdp=false 也应保持 tsubasa 的 udp 为 true', () => {
        const url = 'tsubasa://secret123@203.0.113.10:15300?look=quic&sni=www.bing.com#UDP-Node';
        const [proxy] = urlsToClashProxies([url], { enableUdp: false });
        expect(proxy.udp).toBe(true);
    });

    it('前后端 convertClashProxyToUrl 应正确往返转换 tsubasa (含 IPv6 方括号)', () => {
        const proxy = {
            name: 'US-IPv6',
            type: 'tsubasa',
            server: '2a06:9801:3541::1',
            port: 38524,
            password: 'user:pass',
            udp: true,
            look: 'quic',
            'look-name': 'www.bing.com',
            fec: false,
            harq: true,
            'fec-target': 0.01,
            paths: 2,
            hop: '5m',
            'max-rate': '100M',
            window: 'auto',
            'dialer-proxy': 'Relay',
        };

        const backendUrl = convertClashProxyToUrl(proxy);
        const frontendUrl = convertFrontendClashProxyToUrl(proxy);

        for (const u of [backendUrl, frontendUrl]) {
            expect(validateGeneratedUrl(u)).toBe(true);
            expect(u).toContain('tsubasa://user:pass@[2a06:9801:3541::1]:38524?');
            expect(u).toContain('look=quic');
            expect(u).toContain('sni=www.bing.com');
            expect(u).toContain('fec=0');
            expect(u).not.toContain('harq=0');
            expect(u).toContain('max-rate=100M');
            expect(u).toContain('dp=Relay');
            expect(urlToClashProxy(u)).toEqual(proxy);
        }
    });

    it('generateBuiltinClashConfig 生成的 YAML 应包含 type: tsubasa 节点', () => {
        const url =
            'tsubasa://deadbeef@[2a06:9801:3541::1]:38524?look=quic&sni=www.bing.com&paths=2&hop=5m&max-rate=100&window=auto&fec-target=0.01#US-Tsubasa';
        const yamlConfig = generateBuiltinClashConfig(url);
        const parsed = yaml.load(yamlConfig);

        expect(parsed.proxies).toHaveLength(1);
        expect(parsed.proxies[0].type).toBe('tsubasa');
        expect(parsed.proxies[0].server).toBe('2a06:9801:3541::1');
        expect(parsed.proxies[0].look).toBe('quic');
        expect(parsed.proxies[0]['look-name']).toBe('www.bing.com');
        expect(parsed.proxies[0]['max-rate']).toBe('100M');
    });
});
