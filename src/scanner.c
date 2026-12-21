#include "tree_sitter/parser.h"

#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>

enum TokenType {
    MULTILINE_STRING_START,
    MULTILINE_STRING_CONTENT,
    MULTILINE_STRING_END,
    ELSE_MARKER,
    SLIDE_END,
    ERROR_SENTINEL,
};

typedef struct {
    uint16_t level;
} Scanner;

void *tree_sitter_monocurl_external_scanner_create(void) {
    return calloc(1, sizeof(Scanner));
}

void tree_sitter_monocurl_external_scanner_destroy(void *payload) {
    free(payload);
}

unsigned tree_sitter_monocurl_external_scanner_serialize(
    void *payload,
    char *buffer
) {
    Scanner *scanner = payload;

    buffer[0] = scanner->level & 0xFF;
    buffer[1] = scanner->level >> 8;

    return 2;
}

void tree_sitter_monocurl_external_scanner_deserialize(
    void *payload,
    const char *buffer,
    unsigned length
) {
    Scanner *scanner = payload;

    scanner->level = 0;

    if (length >= 2) {
        scanner->level =
            (uint8_t)buffer[0] |
            ((uint8_t)buffer[1] << 8);
    }
}

/*
 * Consumes:
 *   [=[
 *   [==[
 *   ...
 *
 * Stores the number of '=' characters.
 */
static bool scan_start(Scanner *scanner, TSLexer *lexer) {
    while (
        lexer->lookahead == ' ' ||
        lexer->lookahead == '\t' ||
        lexer->lookahead == '\r'
    ) {
        lexer->advance(lexer, false);
    }

    if (lexer->lookahead != '[')
        return false;

    lexer->advance(lexer, false);

    uint16_t level = 0;

    while (lexer->lookahead == '=') {
        if (level == UINT16_MAX)
            return false;

        level++;
        lexer->advance(lexer, false);
    }

    if (level == 0 || lexer->lookahead != '[')
        return false;

    lexer->advance(lexer, false);

    scanner->level = level;
    lexer->result_symbol = MULTILINE_STRING_START;
    lexer->mark_end(lexer);

    return true;
}

/*
 * Checks whether the current position starts a valid closing
 * delimiter, without consuming it as a token.
 *
 * The lexer is left after the closing delimiter on success.
 * The caller must reset scanner state only when emitting END.
 */
static bool scan_end(Scanner *scanner, TSLexer *lexer) {
    if (lexer->lookahead != ']')
        return false;

    lexer->advance(lexer, false);

    uint16_t level = 0;

    while (lexer->lookahead == '=') {
        if (level == UINT16_MAX)
            return false;

        level++;
        lexer->advance(lexer, false);
    }

    if (level != scanner->level || lexer->lookahead != ']')
        return false;

    lexer->advance(lexer, false);

    return true;
}

/*
 * Scans content until the matching closing delimiter.
 *
 * The content token ends immediately before the closing
 * delimiter, which will be emitted separately.
 */
static bool scan_content(Scanner *scanner, TSLexer *lexer) {
    while (!lexer->eof(lexer)) {
        if (lexer->lookahead == ']') {
            lexer->mark_end(lexer);

            if (scan_end(scanner, lexer)) {
                // Emit content even if it is empty.
                lexer->result_symbol = MULTILINE_STRING_CONTENT;
                return true;
            }
        }

        lexer->advance(lexer, false);
    }

    return false;
}

static bool is_ident_char(int32_t c) {
    return c == '_' || (c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') ||
           (c >= 'A' && c <= 'Z') || c >= 0x80;
}

/*
 * Skips whitespace, newlines and comments without ever being part of the
 * emitted token (the caller must have called `mark_end` already).
 * Returns the first significant code point, which is NOT consumed, except
 * that a lone '/' (division) is consumed and returned.
 */
static int32_t skip_trivia(TSLexer *lexer) {
    while (true) {
        int32_t c = lexer->lookahead;

        if (c == ' ' || c == '\t' || c == '\r' || c == '\n') {
            lexer->advance(lexer, false);
        } else if (c == '#') {
            while (!lexer->eof(lexer) && lexer->lookahead != '\n')
                lexer->advance(lexer, false);
        } else if (c == '/') {
            lexer->advance(lexer, false);
            if (lexer->lookahead != '*')
                return '/';
            lexer->advance(lexer, false);
            while (!lexer->eof(lexer)) {
                if (lexer->lookahead == '*') {
                    lexer->advance(lexer, false);
                    if (lexer->lookahead == '/') {
                        lexer->advance(lexer, false);
                        break;
                    }
                } else {
                    lexer->advance(lexer, false);
                }
            }
        } else {
            return c;
        }
    }
}

/* Matches the keyword `else` (not a prefix of a longer identifier). */
static bool at_else_keyword(TSLexer *lexer) {
    const char *kw = "else";
    for (int i = 0; kw[i]; i++) {
        if (lexer->lookahead != kw[i])
            return false;
        lexer->advance(lexer, false);
    }
    return !is_ident_char(lexer->lookahead);
}

/* Matches the keyword `slide`; it is reserved, so it always starts a section. */
static bool at_slide_header(TSLexer *lexer) {
    const char *kw = "slide";
    for (int i = 0; kw[i]; i++) {
        if (lexer->lookahead != kw[i])
            return false;
        lexer->advance(lexer, false);
    }

    return !is_ident_char(lexer->lookahead);
}

/*
 * Both of these are zero-width tokens that need to know what comes after a
 * run of trivia and delimiters, so they share a single lookahead pass
 * (the lexer cannot be rewound between scans):
 *
 *  - ELSE_MARKER: the next token is `else`, reached over newlines/comments
 *    only. The newlines then belong to the `if` statement.
 *  - SLIDE_END: the next token is a slide header or the end of the file,
 *    reached over newlines, `;` and comments. Those delimiters then belong
 *    to the source file rather than to the slide body.
 */
static bool scan_boundary(TSLexer *lexer, bool want_else, bool want_slide, bool *bailed) {
    // Zero-width token at the exact current position (no whitespace padding)
    lexer->mark_end(lexer);

    while (lexer->lookahead == ' ' || lexer->lookahead == '\t' || lexer->lookahead == '\r')
        lexer->advance(lexer, false);

    int32_t c = lexer->lookahead;

    // Cheap bail-out: only these can lead to `else` / `slide` / EOF
    if (!lexer->eof(lexer) && c != '\n' && c != ';' && c != '#' && c != '/' && c != 's' && c != 'e') {
        *bailed = true;
        return false;
    }

    bool saw_semicolon = false;

    for (;;) {
        c = skip_trivia(lexer);

        if (c == ';') {
            saw_semicolon = true;
            lexer->advance(lexer, false);
            continue;
        }

        break;
    }

    if (lexer->eof(lexer)) {
        if (!want_slide)
            return false;

        lexer->result_symbol = SLIDE_END;
        return true;
    }

    if (want_else && !saw_semicolon && c == 'e' && at_else_keyword(lexer)) {
        lexer->result_symbol = ELSE_MARKER;
        return true;
    }

    if (want_slide && c == 's' && at_slide_header(lexer)) {
        lexer->result_symbol = SLIDE_END;
        return true;
    }

    return false;
}

bool tree_sitter_monocurl_external_scanner_scan(
    void *payload,
    TSLexer *lexer,
    const bool *valid_symbols
) {
    Scanner *scanner = payload;

    // During error recovery every symbol is reported as valid; the delimiter
    // lookahead tokens below are only meaningful in a real parse state.
    const bool recovering = valid_symbols[ERROR_SENTINEL];

    if (!recovering && scanner->level == 0 && (valid_symbols[SLIDE_END] || valid_symbols[ELSE_MARKER])) {
        bool bailed = false;

        if (scan_boundary(lexer, valid_symbols[ELSE_MARKER], valid_symbols[SLIDE_END], &bailed))
            return true;

        // If the pass consumed anything, the lexer cannot be rewound: no other
        // token can match from this position anyway (they start with trivia).
        // If it bailed out immediately, fall through (e.g. `[=[` strings).
        if (!bailed)
            return false;
    }

    if (scanner->level == 0) {
        if (valid_symbols[MULTILINE_STRING_START]) {
            return scan_start(scanner, lexer);
        }

        return false;
    }

    if (valid_symbols[MULTILINE_STRING_CONTENT] && scan_content(scanner, lexer)) {
        lexer->result_symbol = MULTILINE_STRING_CONTENT;

        return true;
    }

    if (valid_symbols[MULTILINE_STRING_END] && scan_end(scanner, lexer)) {
        scanner->level = 0;
        lexer->result_symbol = MULTILINE_STRING_END;
        lexer->mark_end(lexer);

        return true;
    }

    return false;
}
