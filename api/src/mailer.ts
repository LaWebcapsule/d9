import type { Transporter } from 'nodemailer';
import nodemailer from 'nodemailer';
import env from './env.js';
import logger from './logger.js';
import { getConfigFromEnv } from './utils/get-config-from-env.js';
import { MailkubeTransport } from './utils/mailkube-transport.js';
import { mainVersion } from './utils/package.js';

import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

let transporter: Transporter;

export default function getMailer(): Transporter {
	if (transporter) return transporter;

	const transportName = env['EMAIL_TRANSPORT'].toLowerCase();

	if (transportName === 'sendmail') {
		transporter = nodemailer.createTransport({
			sendmail: true,
			newline: env['EMAIL_SENDMAIL_NEW_LINE'] || 'unix',
			path: env['EMAIL_SENDMAIL_PATH'] || '/usr/sbin/sendmail',
		});
	} else if (transportName === 'ses') {
		const aws = require('@aws-sdk/client-sesv2');

		const sesOptions: Record<string, unknown> = getConfigFromEnv('EMAIL_SES_');

		const ses = new aws.SESv2Client(sesOptions);

		transporter = nodemailer.createTransport({
			SES: { sesClient: ses, SendEmailCommand: aws.SendEmailCommand },
		});
	} else if (transportName === 'smtp') {
		let auth: boolean | { user?: string; pass?: string } = false;

		if (env['EMAIL_SMTP_USER'] || env['EMAIL_SMTP_PASSWORD']) {
			auth = {
				user: env['EMAIL_SMTP_USER'],
				pass: env['EMAIL_SMTP_PASSWORD'],
			};
		}

		const tls: Record<string, unknown> = getConfigFromEnv('EMAIL_SMTP_TLS_');

		transporter = nodemailer.createTransport({
			name: env['EMAIL_SMTP_NAME'],
			pool: env['EMAIL_SMTP_POOL'],
			host: env['EMAIL_SMTP_HOST'],
			port: env['EMAIL_SMTP_PORT'],
			secure: env['EMAIL_SMTP_SECURE'],
			ignoreTLS: env['EMAIL_SMTP_IGNORE_TLS'],
			auth,
			tls,
		} as Record<string, unknown>);
	} else if (transportName === 'mailgun') {
		const mg = require('nodemailer-mailgun-transport');

		transporter = nodemailer.createTransport(
			mg({
				auth: {
					api_key: env['EMAIL_MAILGUN_API_KEY'],
					domain: env['EMAIL_MAILGUN_DOMAIN'],
				},
				host: env['EMAIL_MAILGUN_HOST'] || 'api.mailgun.net',
			}) as any
		);
	} else if (transportName === 'sendgrid') {
		let auth: boolean | { user?: string; pass?: string } = false;

		if (env['EMAIL_SENDGRID_API_KEY'] || env['EMAIL_SMTP_PASSWORD']) {
			auth = {
				user: 'apikey',
				pass: env['EMAIL_SENDGRID_API_KEY'],
			};
		}

		transporter = nodemailer.createTransport({
			host: 'smtp.sendgrid.net',
			port: 587,
			auth,
		} as Record<string, unknown>);
	} else if (transportName === 'mailkube') {
		const mailkube = require('@mailkube/mailkube-node');
		const apiKey = env['EMAIL_MAILKUBE_API_KEY'];

		transporter = nodemailer.createTransport(
			new MailkubeTransport(mailkube, {
				// A key read through EMAIL_MAILKUBE_API_KEY_FILE keeps the file's trailing newline
				apiKey: apiKey ? String(apiKey).trim() : undefined,
				userAgentSuffix: String(env['EMAIL_MAILKUBE_USER_AGENT_SUFFIX'] ?? '').trim() || `d9/${mainVersion}`,
			})
		);
	} else {
		logger.warn('Illegal transport given for email. Check the EMAIL_TRANSPORT env var.');
	}

	return transporter;
}
