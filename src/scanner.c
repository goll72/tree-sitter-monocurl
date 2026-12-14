#include "tree_sitter/parser.h"

#include <stdbool.h>
#include <stdint.h>
#include <stdlib.h>

enum TokenType {
    MULTILINE_STRING_START,
    MULTILINE_STRING_CONTENT,
    MULTILINE_STRING_END,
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

bool tree_sitter_monocurl_external_scanner_scan(
    void *payload,
    TSLexer *lexer,
    const bool *valid_symbols
) {
    Scanner *scanner = payload;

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
        
        return true;
    }

    return false;
}
