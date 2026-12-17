import logger from '../logger.js';

const NEXT_NODE_MAJOR = 26;
const SWITCH_DATE = '2028-01-31';
// The switch is announced at least two months ahead (see docs/self-hosted/node-versions.md); warning earlier would log
// on every startup of the supported Node.js version, Docker image included, for most of the major's lifetime.
const WARN_FROM = '2027-12-01';

export function warnNodeVersion(nodeVersion = process.versions.node, now = new Date()): void {
	if (Number(nodeVersion.split('.')[0]) >= NEXT_NODE_MAJOR) return;
	if (now < new Date(WARN_FROM)) return;

	logger.warn(
		`In the next major version, scheduled for ${SWITCH_DATE}, d9 will require Node.js ${NEXT_NODE_MAJOR}. ` +
			`You are currently running Node.js ${nodeVersion}. To ensure a smooth migration, check in advance that your ` +
			`extensions and runtime environment are compatible with Node.js ${NEXT_NODE_MAJOR}. ` +
			`See https://d9.webcapsule.io/self-hosted/node-versions.html`
	);
}
