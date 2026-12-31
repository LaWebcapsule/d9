import type { Editor, Extensions, JSONContent } from '@tiptap/core';
import Heading from '@tiptap/extension-heading';
import Image from '@tiptap/extension-image';
import Paragraph from '@tiptap/extension-paragraph';
import { TableCell, TableHeader, TableKit } from '@tiptap/extension-table';
import { Placeholder } from '@tiptap/extensions';
import { Markdown } from '@tiptap/markdown';
import StarterKit from '@tiptap/starter-kit';
import { find } from 'linkifyjs';

export type RichExtensionsOptions = {
	placeholder?: string;
};

/**
 * Line starts that markdown would read as block syntax (ATX heading, list item, setext underline,
 * thematic break, table delimiter row). Inline syntax characters, `<` and `>` are already escaped by
 * @tiptap/markdown.
 */
const BLOCK_SYNTAX_AT_LINE_START: RegExp[] = [
	/^( {0,3})(#)(?=#{0,5}(?:[ \t]|$))/gm,
	/^( {0,3})([-+])(?=[ \t]|$)/gm,
	/^( {0,3}\d{1,9})([.)])(?=[ \t]|$)/gm,
	/^( {0,3})([-=])(?=[-= \t]*$)/gm,
	// Only `|`, `:`, `-` and whitespace, with at least one `-`: after a line break it turns the line above into a table header
	/^( {0,3})(?=[-|: \t]*-)([-|:])(?=[-|: \t]*$)/gm,
];

/**
 * Backslash-escape paragraph text that would otherwise be parsed as block syntax, so plain text
 * typed in Rich text renders literally. Leading whitespace is dropped: four spaces or a tab would make
 * the paragraph an indented code block, and markdown ignores up to three anyway.
 */
export function escapeBlockSyntax(markdown: string): string {
	return BLOCK_SYNTAX_AT_LINE_START.reduce(
		(text, pattern) => text.replace(pattern, '$1\\$2'),
		markdown.replace(/^[ \t]+/, '')
	);
}

/** URL starts that GFM (as rendered by marked) autolinks in plain text. */
const GFM_AUTOLINK_START = /^(?:(?:https?|ftp):\/\/|www\.)/i;

const hasMark = (node: JSONContent, types: string[]) => (node.marks ?? []).some((mark) => types.includes(mark.type));

/**
 * Split a plain text node so bare URLs and email addresses carry a link mark. Plain text is
 * backslash-escaped on serialization, which would put a literal backslash into the URL marked autolinks.
 */
function linkifyTextNode(node: JSONContent): JSONContent[] {
	const text = node.text ?? '';
	if (hasMark(node, ['link', 'code'])) return [node];

	const matches = find(text).filter(
		(match) => match.type === 'email' || (match.type === 'url' && GFM_AUTOLINK_START.test(match.value))
	);

	if (matches.length === 0) return [node];

	const pieces: JSONContent[] = [];
	let position = 0;

	const pushText = (piece: string, marks = node.marks) => {
		if (piece) pieces.push({ ...node, text: piece, ...(marks?.length ? { marks } : {}) });
	};

	for (const match of matches) {
		pushText(text.slice(position, match.start));

		const href =
			match.type === 'email'
				? `mailto:${match.value}`
				: match.value.startsWith('www.')
					? `http://${match.value}`
					: match.value;

		pushText(match.value, [...(node.marks ?? []), { type: 'link', attrs: { href } }]);
		position = match.end;
	}

	pushText(text.slice(position));

	return pieces;
}

/**
 * Copy of the document where bare URLs and email addresses in plain text are link marks.
 */
export function linkifyBareUrls(node: JSONContent): JSONContent {
	if (!node.content || node.type === 'codeBlock') return node;

	return {
		...node,
		content: node.content.flatMap((child) =>
			child.type === 'text' ? linkifyTextNode(child) : [linkifyBareUrls(child)]
		),
	};
}

const TABLE_CELLS = ['tableCell', 'tableHeader'];

/**
 * Copy of the document where line breaks inside table cells are spaces. A GFM cell is a single line,
 * so a break would be saved as `<br>`, which Rich text can't open again.
 */
export function flattenCellBreaks(node: JSONContent, inCell = false): JSONContent {
	if (inCell && node.type === 'hardBreak') return { type: 'text', text: ' ' };
	if (!node.content) return node;

	const childrenInCell = inCell || TABLE_CELLS.includes(node.type ?? '');
	return { ...node, content: node.content.map((child) => flattenCellBreaks(child, childrenInCell)) };
}

/**
 * The editor's document as markdown. Use instead of `editor.getMarkdown()`.
 */
export function serializeMarkdown(editor: Editor): string {
	return editor.markdown?.serialize(linkifyBareUrls(flattenCellBreaks(editor.getJSON()))) ?? '';
}

/**
 * Backslash-escape a trailing run of `#` in heading markdown; markdown reads it as the optional closing
 * sequence of an ATX heading and drops it.
 */
export function escapeClosingHashes(markdown: string): string {
	return markdown.replace(/([ \t])(#+[ \t]*)$/, '$1\\$2');
}

const RichHeading = Heading.extend({
	renderMarkdown(node, helpers, context) {
		return escapeClosingHashes(this.parent?.(node, helpers, context) ?? '');
	},
});

const RichParagraph = Paragraph.extend({
	renderMarkdown(node, helpers, context) {
		return escapeBlockSyntax(this.parent?.(node, helpers, context) ?? '');
	},
});

/** Shift+Enter and Mod+Enter do nothing while the cursor is in a node of type `name`. */
const swallowLineBreaksIn = (editor: Editor, name: string) => {
	const inNode = () => editor.isActive(name);
	return { 'Shift-Enter': inNode, 'Mod-Enter': inNode };
};

/*
 * A GFM table cell holds one line of inline content: no further paragraphs, lists or code blocks, and
 * no line breaks. Priority is above StarterKit's hard break, so its shortcuts don't run first.
 */
const RichTableCell = TableCell.extend({
	content: 'paragraph',
	priority: 101,
	addKeyboardShortcuts() {
		return swallowLineBreaksIn(this.editor, this.name);
	},
});

const RichTableHeader = TableHeader.extend({
	content: 'paragraph',
	priority: 101,
	addKeyboardShortcuts() {
		return swallowLineBreaksIn(this.editor, this.name);
	},
});

/**
 * Extensions of the Rich text editor. Everything here must round-trip through GFM markdown;
 * StarterKit's underline is disabled because markdown has no underline syntax.
 */
export function createRichExtensions(options: RichExtensionsOptions = {}): Extensions {
	return [
		StarterKit.configure({
			paragraph: false,
			heading: false,
			underline: false,
			link: { openOnClick: false, autolink: true },
		}),
		RichParagraph,
		RichHeading,
		TableKit.configure({ table: { resizable: false }, tableCell: false, tableHeader: false }),
		RichTableCell,
		RichTableHeader,
		Image.configure({ inline: false }),
		Placeholder.configure({ placeholder: options.placeholder ?? '' }),
		Markdown,
	];
}
