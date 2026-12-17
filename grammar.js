/**
 * @file Monocurl grammar for tree-sitter
 * @author goll <joaog.bastos@protonmail.ch>
 * @license MIT
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const IDENT = /[\p{Alphabetic}_][\p{Alphabetic}\p{Number}_]*/;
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
  field("condition", $.expression),
  ")",
  repeat("\n"),
  field("consequence", alias(body, $.statement_group)),
  optional(seq(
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
  field("iterable", $.expression),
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
  field("condition", $.expression),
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
    $._multiline_string_end
  ],

  extras: $ => [
    /[ \t\r]/,
    $.comment
  ],

  conflicts: $ => [
    [$.call],
    [$._decl_argument],
    [$._call_argument_list],
    [$.slide_section],
    [$._toplevel_anim_bound_statement_group]
  ],

  word: $ => $.identifier,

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
      field("module", seq(
        $.identifier,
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
        field("default", $.expression),
        repeat("\n")
      ))
    ),

    _decl_argument_list: $ => seq(
      "|",
      repeat("\n"),
      optional(seq(
        alias($._decl_argument, $.argument),
        repeat(seq(
          repeat("\n"),
          ",",
          repeat("\n"),
          alias($._decl_argument, $.argument)
        )),
        repeat("\n"),
      )),
      "|"
    ), 

    lambda: $ => seq(
      field("arguments", alias($._decl_argument_list, $.argument_list)),
      repeat("\n"),
      field("body", choice(
        $.expression,
        alias($._block_bound_statement_group, $.statement_group)
      ))
    ),
    
    operator: $ => seq("operator", $.lambda),

    list: $ => prec(1, seq(
      "[",
      repeat("\n"),
      optional(seq(
        $.expression,
        repeat(seq(
          repeat("\n"),
          ",",
          repeat("\n"),
          $.expression,
        )),
        repeat("\n")
      )),
      "]"
    )),

    map_entry: $ => seq(
      field("key", $.expression),
      repeat("\n"),
      "->",
      repeat("\n"),
      field("value", $.expression),
    ),
    
    map: $ => prec(0, seq(
      "[",
      repeat("\n"),
      optional(seq(
        $.map_entry,
        repeat(seq(
          repeat("\n"),
          ",",
          repeat("\n"),
          $.map_entry,
        )),
        repeat("\n")
      )),
      "]"
    )),

    let_binding: $ => seq(
      "let",
      field("name", $.pattern),
      "=",
      repeat("\n"),
      field("value", $.expression)
    ),

    var_binding: $ => seq(
      "var",
      field("name", $.pattern),
      "=",
      repeat("\n"),
      field("value", $.expression)
    ),

    mesh_binding: $ => seq(
      "mesh",
      field("name", $.identifier),
      "=",
      repeat("\n"),
      field("value", $.expression),
    ),

    // Only valid in a top-level context (source_file or slide_section root)
    param_binding: $ => seq(
      "param",
      field("name", $.identifier),
      "=",
      field("value", $.expression)
    ),

    _integer: _ => /-?[0-9]+/,
    _decimal: _ => /-?[0-9]+\.[0-9]+/,

    _direction: $ => alias(token.immediate(/l|r|u|d|f|b/), $.direction),
    _unit: $ => alias(token.immediate("dg"), $.unit),

    int_literal: $ => $._integer,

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

    expression: $ => $._assignment_expression,

    assignment: $ => prec.right(PREC.ASSIGNMENT, seq(
      field("left", $._append_expression),
      field("operator", alias(choice("=", ".="), $.assignment_op)),
      repeat("\n"),
      field("right", $._assignment_expression)
    )),

    _assignment_expression: $ => choice(
      $.assignment,
      $._append_expression
    ),

    _append_binary:$ => prec.left(PREC.APPEND, seq(
      field("left", $._append_expression),
      field("operator", alias("..", $.append_op)),
      field("right", $._or_expression)
    )),

    _append_expression: $ => choice(
      alias(
        $._append_binary,
        $.binary
      ),
      $._or_expression
    ),

    _or_binary: $ => prec.left(PREC.OR, seq(
      field("left", $._or_expression),
      field("operator", alias("or", $.logical_op)),
      repeat("\n"),
      field("right", $._and_expression)
    )),

    _or_expression: $ => choice(
      alias(
        $._or_binary,
        $.binary
      ),
      $._and_expression
    ),

    _and_binary: $ => prec.left(PREC.AND, seq(
      field("left", $._and_expression),
      field("operator", alias("and", $.logical_op)),
      repeat("\n"),
      field("right", $._comparison_expression)
    )),

    _and_expression: $ => choice(
      alias(
        $._and_binary,
        $.binary
      ),
      $._comparison_expression
    ),

    _comparison_binary: $ => prec.left(PREC.COMPARISON, seq(
      field("left", $._comparison_expression),
      field(
        "operator",
        alias(
          choice("==", "!=", "<", "<=", ">", ">=", "in"),
          $.comparison_op
        )
      ),
      repeat("\n"),
      field("right", $._additive_expression)
    )),

    _comparison_expression: $ => choice(
      alias(
        $._comparison_binary,
        $.binary
      ),
      $._additive_expression
    ),

    _additive_binary: $ => prec.left(PREC.ADDITIVE, seq(
      field("left", $._additive_expression),
      field("operator", alias(choice("+", "-"), $.arithmetic_op)),
      repeat("\n"),
      field("right", $._multiplicative_expression)
    )),

    _additive_expression: $ => choice(
      alias(
        $._additive_binary,
        $.binary
      ),
      $._multiplicative_expression
    ),

    _multiplicative_binary: $ => prec.left(PREC.MULTIPLICATIVE, seq(
      field("left", $._multiplicative_expression),
      field("operator", alias(choice("*", "/", "//"), $.arithmetic_op)),
      field("right", $._unary_expression)
    )),

    _multiplicative_expression: $ => choice(
      alias(
        $._multiplicative_binary,
        $.binary
      ),
      $._unary_expression
    ),

    _unary: $ => prec(PREC.UNARY, seq(
      field("operator", choice(
        alias("-", $.arithmetic_op),
        alias("not", $.logical_op)
      )),
      field("argument", $._unary_expression)
    )),

    _unary_expression: $ => choice(
      alias($._unary, $.unary),
      $._power_expression
    ),

    _power_binary: $ => prec.right(PREC.POWER, seq(
      field("left", $._postfix_expression),
      field("operator", alias("^", $.arithmetic_op)),
      field("right", $._unary_expression)
    )),

    _power_expression: $ => choice(
      prec.right(PREC.POWER, alias(
        $._power_binary,
        $.binary
      )),
      $._postfix_expression
    ),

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
        ":"
      )),
      field("value", $.expression)
    ),

    _call_argument_list: $ => seq(
      repeat("\n"),
      alias($._call_argument, $.argument),
      repeat(seq(
        repeat("\n"),
        ",",
        repeat("\n"),
        alias($._call_argument, $.argument)
      ))
    ),

    call: $ => prec.left(PREC.POSTFIX, seq(
      optional($.native_marker),
      field("function", $._postfix_expression),
      "(",
      field("arguments", optional(alias($._call_argument_list, $.argument_list))),
      repeat("\n"),
      ")"
    )),

    operator_call: $ => prec.right(PREC.POSTFIX, seq(
      field("operator", $.identifier),
      "{",
      repeat("\n"),
      field("arguments", optional(alias($._call_argument_list, $.argument_list))),
      // NOTE: Monocurl's parser doesn't accept a newline here
      "}",
      repeat("\n"),
      field("target", $._postfix_expression)
    )),

    subscript: $ => prec.left(PREC.POSTFIX, seq(
      field("value", $._postfix_expression),
      "[",
      repeat("\n"),
      field("index", $.expression),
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

    _primary_expression: $ => choice(
      $.identifier,
      $.reference,
      $.stateful_reference,

      $.int_literal,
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

      seq(
        "(",
        repeat("\n"),
        $.expression,
        repeat("\n"),
        ")"
      )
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
    _anim_loop_bound_if_statement: $ => if_statement_rule($, $._anim_bound_if_statement, $._anim_loop_bound_statement_group),
    
    for_statement: $ => for_statement_rule($, $._loop_bound_statement_group),
    _block_bound_for_statement: $ => for_statement_rule($, $._block_loop_bound_statement_group),
    _anim_bound_for_statement: $ => for_statement_rule($, $._anim_loop_bound_statement_group),
    
    while_statement: $ => while_statement_rule($, $._loop_bound_statement_group),
    _block_bound_while_statement: $ => while_statement_rule($, $._block_loop_bound_statement_group),
    _anim_bound_while_statement: $ => while_statement_rule($, $._anim_loop_bound_statement_group),
          
    print_statement: $ => seq(
      "print",
      field("value", $.expression)
    ),

    // Only valid inside a slide section or anim block
    play_statement: $ => seq(
      "play",
      field("value", $.expression)
    ),

    // Only valid inside a lambda or a block
    return_statement: $ => seq(
      "return",
      field("value", $.expression)
    ),

    // Only valid inside a lambda or a block
    dot_statement: $ => seq(
      ".",
      field("value", $.expression)
    ),

    // Only valid inside a loop
    break_statement: _ => "break",
    continue_statement: _ => "continue",

    _invariant_statement: $ => choice(
      $.print_statement,

      $.let_binding,
      $.var_binding,
      $.mesh_binding,

      $.expression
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
      field("name", $.string_literal),
      "\n",
      field("body", optional(
        alias(
          $._toplevel_anim_bound_statement_group,
          $.statement_group
        )
      ))
    ),
  }
});
