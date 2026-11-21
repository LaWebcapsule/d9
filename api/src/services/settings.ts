import { InvalidPayloadException } from '../exceptions/index.js';
import type { AbstractServiceOptions, Item, MutationOptions, PrimaryKey } from '../types/index.js';
import { ItemsService } from './items.js';

export class SettingsService extends ItemsService {
	constructor(options: AbstractServiceOptions) {
		super('directus_settings', options);
	}

	override async createOne(data: Partial<Item>, opts: MutationOptions = {}): Promise<PrimaryKey> {
		try {
			this.checkProjectColor(data);
		} catch (err: any) {
			opts.preMutationException = err;
		}

		return await super.createOne(data, opts);
	}

	override async updateMany(
		keys: PrimaryKey[],
		data: Partial<Item>,
		opts: MutationOptions = {}
	): Promise<PrimaryKey[]> {
		try {
			this.checkProjectColor(data);
		} catch (err: any) {
			opts.preMutationException = err;
		}

		return await super.updateMany(keys, data, opts);
	}

	/**
	 * The project color is rendered into the app's favicon and into mail templates, so only a hex color is accepted
	 */
	private checkProjectColor(data: Partial<Item>): void {
		const color = data['project_color'];

		if (color === undefined || color === null) return;

		if (typeof color !== 'string' || /^#([a-f\d]{3,4}|([a-f\d]{2}){3,4})$/i.test(color) === false) {
			throw new InvalidPayloadException(`"project_color" has to be a hex color, like "#6644FF".`);
		}
	}
}
