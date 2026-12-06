import type { Address, MailMessage, MailMessageData, SentMessageInfo, Transport } from 'nodemailer';

// The SDK is an optional dependency: these describe the part of it this transport uses, so the API builds without it
// installed
export interface MailkubeClientOptions {
	apiKey?: string | undefined;
	userAgentSuffix?: string;
	fetch?: typeof globalThis.fetch;
}

export interface MailkubeAttachment {
	filename: string;
	content: string | Uint8Array;
	contentType?: string;
}

export interface MailkubeSendParams {
	from: string;
	to: string[];
	subject: string;
	html?: string;
	text?: string;
	cc?: string[];
	bcc?: string[];
	replyTo?: string[];
	headers?: Record<string, string>;
	attachments?: MailkubeAttachment[];
}

export interface MailkubeClient {
	emails: { send(params: MailkubeSendParams): Promise<{ id: string; messageId?: string | undefined }> };
	credential: { info(): Promise<unknown> };
}

export interface MailkubeModule {
	Mailkube: new (options: MailkubeClientOptions) => MailkubeClient;
	version: string;
}

// Message parts the Mailkube API has no field for
const UNSUPPORTED_FIELDS = ['raw', 'amp', 'icalEvent', 'alternatives'] as const;

// Set by nodemailer on the compiled message from `priority`, outside normalizedHeaders
const PRIORITY_HEADERS = ['X-Priority', 'X-MSMail-Priority', 'Importance'];

// GET /api-keys/me has a small rate limit of its own, and MailService and /server/health both verify, so a result
// is reused for a while
const VERIFIED_TTL = 5 * 60 * 1000;
const FAILED_TTL = 60 * 1000;

export class MailkubeTransport implements Transport<SentMessageInfo> {
	name = 'Mailkube';
	version: string;

	private client: MailkubeClient | undefined;
	private verification: { result: Promise<true>; expires: number } | undefined;
	private verified = false;

	constructor(private mailkube: MailkubeModule, private options: MailkubeClientOptions) {
		this.version = mailkube.version;
	}

	send(mail: MailMessage<SentMessageInfo>, callback: (err: Error | null, info?: SentMessageInfo) => void): void {
		const envelope = mail.message.getEnvelope();
		const priorityHeaders = getPriorityHeaders(mail);

		mail.normalize((err, data) => {
			if (err) return callback(err);

			Promise.resolve()
				.then(() => this.getClient().emails.send(toSendParams(data, priorityHeaders)))
				.then((email) => callback(null, { envelope, messageId: email.messageId ?? email.id, id: email.id }), callback);
		});
	}

	verify(callback?: (err: Error | null, success?: true) => void): Promise<true> | undefined {
		const verified = this.checkKey();

		if (!callback) return verified;

		verified.then((success) => callback(null, success), callback);
		return undefined;
	}

	private checkKey(): Promise<true> {
		const now = Date.now();

		if (this.verification && now < this.verification.expires) return this.verification.result;

		const result: Promise<true> = Promise.resolve()
			.then(() => this.getClient().credential.info())
			.then(
				() => {
					this.verified = true;
					return true as const;
				},
				(error) => {
					// A rate limit says nothing about the key: keep the last success
					if (this.verified && error?.statusCode === 429) return true as const;

					this.verified = false;
					this.verification = { result, expires: Date.now() + FAILED_TTL };
					throw error;
				}
			);

		this.verification = { result, expires: now + VERIFIED_TTL };
		return result;
	}

	// Built on first use: a missing or malformed key then fails the send or the health check, whereas a throw from
	// getMailer() escapes the try block of the health check
	private getClient(): MailkubeClient {
		this.client ??= new this.mailkube.Mailkube(this.options);
		return this.client;
	}
}

export function toSendParams(data: MailMessageData, extraHeaders: Record<string, string>): MailkubeSendParams {
	for (const field of UNSUPPORTED_FIELDS) {
		const value = data[field];

		if (Array.isArray(value) ? value.length > 0 : value) {
			throw new Error(`The Mailkube transport cannot send "${field}": the Mailkube API has no field for it`);
		}
	}

	const params: MailkubeSendParams = {
		from: formatAddresses(data.from)[0]!,
		to: formatAddresses(data.to),
		subject: data.subject ?? '',
	};

	if (typeof data.html === 'string') params.html = data.html;
	if (typeof data.text === 'string') params.text = data.text;

	for (const key of ['cc', 'bcc', 'replyTo'] as const) {
		const addresses = formatAddresses(data[key]);

		if (addresses.length > 0) params[key] = addresses;
	}

	const headers = { ...data.normalizedHeaders, ...extraHeaders };

	if (Object.keys(headers).length > 0) params.headers = headers;

	if (data.attachments?.length) {
		params.attachments = data.attachments.map((attachment) => {
			if (attachment.cid) {
				throw new Error('The Mailkube transport cannot send "cid" attachments: the Mailkube API has no inline parts');
			}

			// normalize() leaves either a base64 string or a UTF-8 one, which the SDK would take as base64 already
			const content = attachment.content as string;

			return {
				filename: attachment.filename as string,
				contentType: attachment.contentType as string,
				content: attachment.encoding === 'base64' ? content : Buffer.from(content),
			};
		});
	}

	return params;
}

function getPriorityHeaders(mail: MailMessage<SentMessageInfo>): Record<string, string> {
	const headers: Record<string, string> = {};

	for (const key of PRIORITY_HEADERS) {
		const value = mail.message.getHeader(key);

		if (value) headers[key] = String(value);
	}

	return headers;
}

// normalize() leaves parsed addresses, or groups of them, as a list, and `from` as a single one
function formatAddresses(value: unknown): string[] {
	const addresses = ([] as Address[]).concat((value ?? []) as Address | Address[]);

	return addresses.flatMap((entry) => (entry.group ? entry.group.map(formatAddress) : formatAddress(entry)));
}

function formatAddress({ name, address }: Address): string {
	return name ? `"${name.replace(/["\\]/g, '\\$&')}" <${address}>` : address!;
}
