import { lookup } from "node:dns/promises";
import { BlockList } from "node:net";

const BLOCKED_IPV4_RANGES: [string, number][] = [
	["0.0.0.0", 8], // unspecified
	["10.0.0.0", 8], // private
	["100.64.0.0", 10], // CGNAT
	["127.0.0.0", 8], // loopback
	["169.254.0.0", 16], // link-local, cloud metadata
	["172.16.0.0", 12], // private
	["192.0.0.0", 24], // IETF protocol assignments
	["192.0.2.0", 24], // documentation
	["192.168.0.0", 16], // private
	["198.18.0.0", 15], // benchmarking
	["198.51.100.0", 24], // documentation
	["203.0.113.0", 24], // documentation
	["224.0.0.0", 4], // multicast
	["240.0.0.0", 4], // reserved, broadcast
];

const BLOCKED_IPV6_RANGES: [string, number][] = [
	["::", 96], // unspecified, loopback, IPv4-compatible
	["64:ff9b::", 96], // NAT64
	["64:ff9b:1::", 48], // local-use NAT64
	["2001:db8::", 32], // documentation
	["2002::", 16], // 6to4
	["fc00::", 7], // unique local
	["fe80::", 10], // link-local
	["fec0::", 10], // site-local
	["ff00::", 8], // multicast
];

// BlockList also matches IPv4-mapped IPv6 addresses against the IPv4 ranges
const blockedAddresses = new BlockList();
for (const [network, prefix] of BLOCKED_IPV4_RANGES) {
	blockedAddresses.addSubnet(network, prefix, "ipv4");
}
for (const [network, prefix] of BLOCKED_IPV6_RANGES) {
	blockedAddresses.addSubnet(network, prefix, "ipv6");
}

function isBlockedAddress(address: string, family: number) {
	// BlockList never matches addresses with a zone suffix (fe80::1%eth0)
	const withoutZone = address.split("%")[0]!;
	return blockedAddresses.check(withoutZone, family === 6 ? "ipv6" : "ipv4");
}

export async function assertSafeWebhookUrl(url: unknown): Promise<void> {
	const parsed = typeof url === "string" && URL.canParse(url) ? new URL(url) : null;
	if (!parsed || !["http:", "https:"].includes(parsed.protocol)) {
		throw createError({ statusCode: 400, message: "Invalid webhook URL format" });
	}

	// Local webhooks are allowed in development
	if (import.meta.dev) return;

	const hostname = parsed.hostname.replace(/^\[|\]$/g, "");
	const addresses = await lookup(hostname, { all: true }).catch(() => []);

	if (!addresses.length) {
		throw createError({ statusCode: 400, message: "Webhook host could not be resolved" });
	}

	if (addresses.some(({ address, family }) => isBlockedAddress(address, family))) {
		throw createError({ statusCode: 400, message: "Webhook URL must point to a public address" });
	}
}
