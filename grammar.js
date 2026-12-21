/**
 * @file Monocurl grammar for tree-sitter
 * @author goll <joaog.bastos@protonmail.ch>
 * @license MIT
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const IDENT = /[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*/u;
const DELIM = /\n|;/;

const PREC = {
  POSTFIX: 10,
  POWER: 9,
  UNARY: 8,
  MULTIPLICATIVE: 7,
  ADDITIVE: 6,
  COMPARISON: 5,
  AND: 4,
  OR: 3,
  APPEND: 2,
  ASSIGNMENT: 1
};

/**
 * @param {RuleOrLiteral} rule
 * @param {Partial<{ braced: boolean, leading_delim: boolean, trailing_delim: boolean, optional_body: boolean }>} opts
 */
const statement_group_rule = (
  rule,
  opts = {}
) => {
  let {
    braced = true,
    leading_delim = true,
    trailing_delim = true,
    optional_body = true
  } = opts;

  let statement_list = seq(
    rule,
    repeat(seq(
      repeat1(DELIM),
      rule
    )),
    ...(trailing_delim ? [repeat(DELIM)] : [])
  );

  return seq(
    ...(braced ? ["{"] : []),
    ...(leading_delim ? [repeat(DELIM)] : []),
    ...(optional_body ? [optional(statement_list)] : [statement_list]),
    ...(braced ? ["}"] : [])
  );
};

/**
 * @template {string} T
 * @param {GrammarSymbols<T>} $
 * @param {RuleOrLiteral} recursor
 * @param {RuleOrLiteral} body
 */
const if_statement_rule = ($, recursor, body) => seq(
  "if",
  "(",
  repeat("\n"),
  field("condition", $._expression),
  ")",
  repeat("\n"),
  field("consequence", alias(body, $.statement_group)),
  optional(seq(
    $._else_marker,
    repeat("\n"),
    "else",
    field("alternative", choice(
      alias(body, $.statement_group),
      alias(recursor, $.if_statement)
    ))
  ))
);

/**
 * @template {string} T
 * @param {GrammarSymbols<T>} $
 * @param {RuleOrLiteral} body
 */
const for_statement_rule = ($, body) => seq(
  "for",
  "(",
  field("pattern", $.pattern),
  "in",
  field("iterable", $._expression),
  ")",
  repeat("\n"),
  field("body", alias(body, $.statement_group))
);

/**
 * @template {string} T
 * @param {GrammarSymbols<T>} $
 * @param {RuleOrLiteral} body
 */
const while_statement_rule = ($, body) => seq(
  "while",
  "(",
  field("condition", $._expression),
  ")",
  repeat("\n"),
  field("body", alias(body, $.statement_group))
);

export default grammar({
  name: "monocurl",

  // Lua-like multiline strings but with at least one equal sign to remove ambiguity
  externals: $ => [
    $._multiline_string_start,
    $._multiline_string_content,
    $._multiline_string_end,
    // Zero-width: `else` follows (past newlines and comments)
    $._else_marker,
    // Zero-width: the body of a slide section ends here, i.e. what
    // follows (past delimiters and trivia) is the next `slide` or EOF
    $._slide_end,
    // Never produced; only valid while recovering from a syntax error
    $._error_sentinel
  ],

  extras: $ => [
    /[ \t\r]/,
    $.comment
  ],

  word: $ => $.identifier,

  reserved: {
    global: _ => [
      "import", "break", "block", "continue", "return", "if", "else", "for",
      "while", "operator", "let", "var", "mesh", "param", "anim", "play",
      "print", "slide", "nil", "__monocurl__native__", "and", "or", "not", "in"
    ]
  },

  rules: {
    source_file: $ => seq(
      repeat(DELIM),
      optional($._import_statement_group),
      optional($._toplevel_statement_group),
      repeat(seq(
        $.slide_section,
        repeat(DELIM)
      ))
    ),

    comment: _ => token(
      choice(
        seq("#", /[^\n]*/),
        seq("/*", /[^*]*\*+([^/*][^*]*\*+)*/, "/")
      )
    ),

    import_statement: $ => seq(
      "import",
      // Module paths don't use the `$.identifier` token
      // rule directly so that reserved words are allowed
      field("module", seq(
        // `prec(1, ...)` is used to prevent tree-sitter from merging
        // `token(IDENT)` and `$.identifier` to the same token
        alias(token(prec(1, IDENT)), $.identifier),
        repeat(seq(
          token.immediate("."),
          alias(token.immediate(IDENT), $.identifier)
        ))
      ))
    ),

    _import_statement_group: $ => statement_group_rule(
      $.import_statement,
      { braced: false, leading_delim: false, optional_body: false }
    ),

    identifier: _ => token(IDENT),

    _decl_argument: $ => seq(
      optional(field("ref", "&")),
      field("name", $.identifier),
      repeat("\n"),
      optional(seq(
        "=",
        repeat("\n"),
        field("default", $._expression),
        repeat("\n")
      ))
    ),

    _decl_argument_list: $ => seq(
      "|",
      repeat("\n"),
      optional(seq(
        alias($._decl_argument, $.argument),
        repeat(seq(
          ",",
          repeat("\n"),
          alias($._decl_argument, $.argument)
        ))
      )),
      "|"
    ),

    lambda: $ => seq(
      field("arguments", alias($._decl_argument_list, $.argument_list)),
      repeat("\n"),
      field("body", choice(
        $._expression,
        alias($._block_bound_statement_group, $.statement_group)
      ))
    ),

    operator: $ => seq("operator", $.lambda),

    list: $ => prec(1, seq(
      "[",
      repeat("\n"),
      optional(seq(
        $._expression,
        repeat(seq(
          repeat("\n"),
          ",",
          repeat("\n"),
          $._expression,
        )),
        repeat("\n")
      )),
      "]"
    )),

    map_entry: $ => seq(
      field("key", $._expression),
      repeat("\n"),
      "->",
      repeat("\n"),
      field("value", $._expression),
    ),

    map: $ => prec(0, seq(
      "[",
      repeat("\n"),
      optional(choice(
        seq(
          "->",
          repeat("\n")
        ),
        seq(
          $.map_entry,
          repeat(seq(
            repeat("\n"),
            ",",
            repeat("\n"),
            $.map_entry,
          )),
          repeat("\n")
        )
      )),
      "]"
    )),

    let_binding: $ => seq(
      "let",
      field("name", $.pattern),
      "=",
      repeat("\n"),
      field("value", $._expression)
    ),

    var_binding: $ => seq(
      "var",
      field("name", $.pattern),
      "=",
      repeat("\n"),
      field("value", $._expression)
    ),

    mesh_binding: $ => seq(
      "mesh",
      field("name", $.identifier),
      "=",
      repeat("\n"),
      field("value", $._expression),
    ),

    // Only valid in a top-level context (source_file or slide_section root)
    param_binding: $ => seq(
      "param",
      field("name", $.identifier),
      "=",
      field("value", $._expression)
    ),

    _integer: _ => /-?[0-9]+/,
    _decimal: _ => /-?[0-9]+\.[0-9]+/,

    _direction: $ => alias(token.immediate(/l|r|u|d|f|b/), $.direction),
    _unit: $ => alias(token.immediate("dg"), $.unit),

    int_literal: $ => $._integer,

    imaginary_literal: $ => choice(
      seq(
        field("value", alias($._decimal, $.number)),
        token.immediate("i")
      ),
      seq(
        field("value", alias($._integer, $.number)),
        token.immediate("i")
      )
    ),

    float_literal: $ => choice(
      seq(
        field("value", alias($._decimal, $.number)),
        optional(field("unit", $._unit))
      ),
      seq(
        field("value", alias($._integer, $.number)),
        field("unit", $._unit)
      )
    ),

    direction_literal: $ => seq(
      field("magnitude", alias(choice($._decimal, $._integer), $.number)),
      field("direction", $._direction)
    ),

    string_literal: $ => seq(
      '"',
      field("content", alias(
        optional(token.immediate(/([^%"\n]|%[n"%])+/)),
        $.string_content
      )),
      token.immediate('"')
    ),

    multiline_string_literal: $ => seq(
      $._multiline_string_start,
      field("content", alias(
        $._multiline_string_content,
        $.string_content
      )),
      $._multiline_string_end
    ),

    nil_literal: _ => "nil",

    block: $ => seq(
      "block",
      field("body", alias($._block_bound_statement_group, $.statement_group))
    ),

    anim: $ => seq(
      "anim",
      field("body", alias($._anim_bound_statement_group, $.statement_group)),
    ),

    // Flat expression grammar - single hidden _expression choice replaces the precedence ladder
    _expression: $ => choice(
      $.assignment,
      alias($._append_binary, $.binary),
      alias($._or_binary, $.binary),
      alias($._and_binary, $.binary),
      alias($._comparison_binary, $.binary),
      alias($._additive_binary, $.binary),
      alias($._multiplicative_binary, $.binary),
      alias($._unary, $.unary),
      alias($._power_binary, $.binary),
      $._postfix_expression
    ),

    assignment: $ => prec.right(PREC.ASSIGNMENT, seq(
      field("left", $._expression),
      field("operator", alias(choice("=", ".="), $.assignment_op)),
      repeat("\n"),
      field("right", $._expression)
    )),

    _append_binary: $ => prec.left(PREC.APPEND, seq(
      field("left", $._expression),
      field("operator", alias("..", $.append_op)),
      field("right", $._expression)
    )),

    _or_binary: $ => prec.left(PREC.OR, seq(
      field("left", $._expression),
      field("operator", alias("or", $.logical_op)),
      repeat("\n"),
      field("right", $._expression)
    )),

    _and_binary: $ => prec.left(PREC.AND, seq(
      field("left", $._expression),
      field("operator", alias("and", $.logical_op)),
      repeat("\n"),
      field("right", $._expression)
    )),

    _comparison_binary: $ => prec.left(PREC.COMPARISON, seq(
      field("left", $._expression),
      field(
        "operator",
        alias(
          choice("==", "!=", "<", "<=", ">", ">=", "in"),
          $.comparison_op
        )
      ),
      repeat("\n"),
      field("right", $._expression)
    )),

    _additive_binary: $ => prec.left(PREC.ADDITIVE, seq(
      field("left", $._expression),
      field("operator", alias(choice("+", "-"), $.arithmetic_op)),
      repeat("\n"),
      field("right", $._expression)
    )),

    _multiplicative_binary: $ => prec.left(PREC.MULTIPLICATIVE, seq(
      field("left", $._expression),
      field("operator", alias(choice("*", "/", "//"), $.arithmetic_op)),
      field("right", $._expression)
    )),

    _unary: $ => prec(PREC.UNARY, seq(
      field("operator", choice(
        alias("-", $.arithmetic_op),
        alias("not", $.logical_op)
      )),
      field("argument", $._expression)
    )),

    _power_binary: $ => prec.right(PREC.POWER, seq(
      field("left", $._postfix_expression),
      field("operator", alias("^", $.arithmetic_op)),
      field("right", $._expression)
    )),

    _postfix_expression: $ => choice(
      $._primary_expression,
      $.call,
      $.operator_call,
      $.subscript,
      $.access
    ),

    native_marker: _ => "__monocurl__native__",

    _call_argument: $ => seq(
      optional(seq(
        field("label", $.identifier),
        ":",
        repeat("\n")
      )),
      field("value", $._expression)
    ),

    // Owns leading and trailing newlines to remove a parsing conflict
    _call_argument_list: $ => seq(
      repeat("\n"),
      alias($._call_argument, $.argument),
      repeat(seq(
        repeat("\n"),
        ",",
        repeat("\n"),
        alias($._call_argument, $.argument)
      )),
      repeat("\n")
    ),

    // Same as `_call_argument_list`, but without trailing newlines
    // (rejected by Monocurl's own parser)
    _operator_call_argument_list: $ => seq(
      repeat("\n"),
      alias($._call_argument, $.argument),
      repeat(seq(
        repeat("\n"),
        ",",
        repeat("\n"),
        alias($._call_argument, $.argument)
      ))
    ),

    call: $ => choice(
      prec.left(PREC.POSTFIX, seq(
        field("function", $._postfix_expression),
        "(",
        // `choice` instead of `optional` to remove a parsing conflict
        choice(
          field("arguments", alias($._call_argument_list, $.argument_list)),
          repeat("\n")
        ),
        ")"
      )),
      prec.left(PREC.POSTFIX + 1, seq(
        $.native_marker,
        field("function", $._postfix_expression),
        "(",
        // `choice` instead of `optional` to remove a parsing conflict
        choice(
          field("arguments", alias($._call_argument_list, $.argument_list)),
          repeat("\n")
        ),
        ")"
      ))
    ),

    operator_call: $ => prec.right(PREC.POSTFIX, seq(
      field("operator", $.identifier),
      "{",
      optional(field("arguments",
        alias($._operator_call_argument_list, $.argument_list)
      )),
      // NOTE: Monocurl's parser doesn't accept a newline here
      "}",
      repeat("\n"),
      field("target", $._postfix_expression)
    )),

    subscript: $ => prec.left(PREC.POSTFIX, seq(
      field("value", $._postfix_expression),
      "[",
      repeat("\n"),
      field("index", $._expression),
      repeat("\n"),
      "]"
    )),

    access: $ => prec.left(PREC.POSTFIX, seq(
      field("value", $._postfix_expression),
      ".",
      field("attribute", $.identifier)
    )),

    reference: $ => seq(
      "&",
      field("name", $.identifier)
    ),

    stateful_reference: $ => seq(
      "$",
      field("name", $.identifier)
    ),

    parenthesized: $ => seq(
      "(",
      repeat("\n"),
      $._expression,
      repeat("\n"),
      ")"
    ),

    _primary_expression: $ => choice(
      $.identifier,
      $.reference,
      $.stateful_reference,

      $.int_literal,
      $.imaginary_literal,
      $.float_literal,
      $.direction_literal,
      $.string_literal,
      $.multiline_string_literal,
      $.nil_literal,

      $.list,
      $.map,

      $.lambda,
      $.operator,

      $.block,
      $.anim,

      $.parenthesized
    ),

    list_pattern: $ => seq(
      "[",
      repeat("\n"),
      optional(
        seq(
          $.pattern,
          repeat(seq(
            repeat("\n"),
            ",",
            repeat("\n"),
            $.pattern,
          )),
          repeat("\n")
        ),
      ),
      "]"
    ),

    pattern: $ => choice(
      alias($.identifier, $.identifier_pattern),
      $.list_pattern
    ),

    if_statement: $ => if_statement_rule($, $.if_statement, $._statement_group),
    _block_bound_if_statement: $ => if_statement_rule($, $._block_bound_if_statement, $._block_bound_statement_group),
    _loop_bound_if_statement: $ => if_statement_rule($, $._loop_bound_if_statement, $._loop_bound_statement_group),
    _block_loop_bound_if_statement: $ => if_statement_rule($, $._block_loop_bound_if_statement, $._block_loop_bound_statement_group),
    _anim_bound_if_statement: $ => if_statement_rule($, $._anim_bound_if_statement, $._anim_bound_statement_group),
    _anim_loop_bound_if_statement: $ => if_statement_rule($, $._anim_loop_bound_if_statement, $._anim_loop_bound_statement_group),

    for_statement: $ => for_statement_rule($, $._loop_bound_statement_group),
    _block_bound_for_statement: $ => for_statement_rule($, $._block_loop_bound_statement_group),
    _anim_bound_for_statement: $ => for_statement_rule($, $._anim_loop_bound_statement_group),

    while_statement: $ => while_statement_rule($, $._loop_bound_statement_group),
    _block_bound_while_statement: $ => while_statement_rule($, $._block_loop_bound_statement_group),
    _anim_bound_while_statement: $ => while_statement_rule($, $._anim_loop_bound_statement_group),

    print_statement: $ => seq(
      "print",
      field("value", $._expression)
    ),

    // Only valid inside a slide section or anim block
    play_statement: $ => seq(
      "play",
      field("value", $._expression)
    ),

    // Only valid inside a lambda or a block
    return_statement: $ => seq(
      "return",
      repeat("\n"),
      field("value", $._expression)
    ),

    // Only valid inside a lambda or a block
    dot_statement: $ => seq(
      ".",
      repeat("\n"),
      field("value", $._expression)
    ),

    // Only valid inside a loop
    break_statement: _ => "break",
    continue_statement: _ => "continue",

    _invariant_statement: $ => choice(
      $.print_statement,

      $.let_binding,
      $.var_binding,
      $.mesh_binding,

      $._expression
    ),

    _statement: $ => choice(
      $.if_statement,
      $.for_statement,
      $.while_statement,

      $._invariant_statement
    ),

    _toplevel_statement: $ => choice(
      $._statement,
      $.param_binding
    ),

    _block_bound_statement: $ => choice(
      alias($._block_bound_if_statement, $.if_statement),
      alias($._block_bound_for_statement, $.for_statement),
      alias($._block_bound_while_statement, $.while_statement),

      $.return_statement,
      $.dot_statement,

      $._invariant_statement
    ),

    _loop_bound_statement: $ => choice(
      alias($._loop_bound_if_statement, $.if_statement),
      $.for_statement,
      $.while_statement,

      $.break_statement,
      $.continue_statement,

      $._invariant_statement
    ),

    _block_loop_bound_statement: $ => choice(
      alias($._block_loop_bound_if_statement, $.if_statement),
      alias($._block_bound_for_statement, $.for_statement),
      alias($._block_bound_while_statement, $.while_statement),

      $.return_statement,
      $.dot_statement,

      $.break_statement,
      $.continue_statement,

      $._invariant_statement
    ),

    _anim_bound_statement: $ => choice(
      alias($._anim_bound_if_statement, $.if_statement),
      alias($._anim_bound_for_statement, $.for_statement),
      alias($._anim_bound_while_statement, $.while_statement),

      $.play_statement,

      $._invariant_statement
    ),

    _toplevel_anim_bound_statement: $ => choice(
      $._anim_bound_statement,
      $.param_binding,
    ),

    _anim_loop_bound_statement: $ => choice(
      alias($._anim_loop_bound_if_statement, $.if_statement),
      // These constructs allow loop-bound statements
      // in their bodies already, so we don't have to
      // duplicate the for_statement/while_statement
      // rules for the anim + loop case.
      alias($._anim_bound_for_statement, $.for_statement),
      alias($._anim_bound_while_statement, $.while_statement),

      $.play_statement,

      $.break_statement,
      $.continue_statement,

      $._invariant_statement
    ),

    _statement_group: $ => statement_group_rule($._statement),

    _block_bound_statement_group: $ => statement_group_rule($._block_bound_statement),
    _loop_bound_statement_group: $ => statement_group_rule($._loop_bound_statement),

    _block_loop_bound_statement_group: $ => statement_group_rule($._block_loop_bound_statement),

    _anim_bound_statement_group: $ => statement_group_rule($._anim_bound_statement),
    _anim_loop_bound_statement_group: $ => statement_group_rule($._anim_loop_bound_statement),

    _toplevel_statement_group: $ => statement_group_rule(
      $._toplevel_statement,
      { braced: false, leading_delim: false, optional_body: false }
    ),

    _toplevel_anim_bound_statement_group: $ => statement_group_rule(
      $._toplevel_anim_bound_statement,
      { braced: false, trailing_delim: false, optional_body: false }
    ),

    slide_section: $ => seq(
      "slide",
      optional(field("name", $.string_literal)),
      "\n",
      field("body", optional(
        alias(
          $._toplevel_anim_bound_statement_group,
          $.statement_group
        )
      )),
      $._slide_end
    ),
  }
});
