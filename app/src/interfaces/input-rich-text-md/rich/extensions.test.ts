import { Editor } from '@tiptap/core';
import { afterEach, describe, expect, test } from 'vitest';
import { createRichExtensions, serializeMarkdown } from './extensions';
import { isRepresentable } from './markdown';

let editor: Editor | undefined;

afterEach(() => {
	editor?.destroy();
	editor = undefined;
});

/** Editor holding a one-cell table, with the cursor after the text of its body cell. */
function editorInTableCell(): Editor {
	editor = new Editor({ extensions: createRichExtensions(), content: '| h |\n| - |\n| a |', contentType: 'markdown' });

	let position = 0;

	editor.state.doc.descendants((node, pos) => {
		if (node.text === 'a') position = pos + node.nodeSize;
	});

	editor.commands.setTextSelection(position);
	return editor;
}

const serialize = (instance: Editor) => serializeMarkdown(instance).trim();

describe('table cells hold a single line of inline content, as a GFM cell does', () => {
	test.each([
		['Enter', (e: Editor) => e.commands.splitBlock()],
		['bullet list', (e: Editor) => e.commands.toggleBulletList()],
		['code block', (e: Editor) => e.commands.toggleCodeBlock()],
	])('%s in a cell is refused', (_name, command) => {
		const instance = editorInTableCell();

		expect(command(instance)).toBe(false);
		instance.commands.insertContent('b');

		const markdown = serialize(instance);
		expect(markdown).toMatch(/\| ab +\|/);
		expect(isRepresentable(markdown)).toBe(true);
	});

	test('Shift+Enter in a cell inserts no line break', () => {
		const instance = editorInTableCell();
		instance.commands.keyboardShortcut('Shift-Enter');

		expect(serialize(instance)).not.toContain('<br>');
	});

	test('a line break that gets into a cell anyway is saved as a space', () => {
		const instance = editorInTableCell();
		instance.commands.setHardBreak();
		instance.commands.insertContent('b');

		const markdown = serialize(instance);
		expect(markdown).toMatch(/\| a b +\|/);
		expect(isRepresentable(markdown)).toBe(true);
	});

	test('Shift+Enter outside a table still inserts a line break', () => {
		editor = new Editor({ extensions: createRichExtensions(), content: 'a', contentType: 'markdown' });
		editor.commands.setTextSelection(2);
		editor.commands.keyboardShortcut('Shift-Enter');
		editor.commands.insertContent('b');

		expect(serialize(editor)).toBe('a  \nb');
	});
});
