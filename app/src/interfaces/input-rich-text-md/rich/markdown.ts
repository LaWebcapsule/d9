import { Editor, type JSONContent } from '@tiptap/core';
import { marked } from 'marked';
import { createRichExtensions, serializeMarkdown } from './extensions';

function withEditor<T>(content: string | JSONContent, contentType: 'markdown' | 'json', fn: (editor: Editor) => T): T {
	const editor = new Editor({ extensions: createRichExtensions(), content, contentType });

	try {
		return fn(editor);
	} finally {
		editor.destroy();
	}
}

export function markdownToRich(markdown: string): JSONContent {
	return withEditor(markdown, 'markdown', (editor) => editor.getJSON());
}

export function richToMarkdown(doc: JSONContent): string {
	return withEditor(doc, 'json', serializeMarkdown);
}

/**
 * Whitespace-normalized HTML as rendered by the app's markdown renderer. `mangle` is off because it
 * randomly entity-encodes email addresses, which would make two renders of the same input differ.
 */
function render(markdown: string): string {
	return marked(markdown, { mangle: false }).replace(/\s+/g, ' ').trim();
}

function childTokens(token: marked.Token): marked.Token[] {
	if (token.type === 'list') return token.items;
	if (token.type === 'table') return [...token.header, ...token.rows.flat()].flatMap((cell) => cell.tokens);
	return 'tokens' in token ? (token.tokens ?? []) : [];
}

function hasUnsupportedToken(tokens: marked.Token[]): boolean {
	return tokens.some((token) => {
		if (token.type === 'html') return true;
		if (token.type === 'code' && token.codeBlockStyle === 'indented') return true;

		return hasUnsupportedToken(childTokens(token));
	});
}

/**
 * Whether the markdown can be edited in Rich text without changing how it renders.
 */
export function isRepresentable(markdown: string): boolean {
	try {
		const tokens = marked.lexer(markdown);

		if (Object.keys(tokens.links).length > 0) return false;
		if (hasUnsupportedToken(tokens)) return false;

		return render(richToMarkdown(markdownToRich(markdown))) === render(markdown);
	} catch {
		return false;
	}
}
