(identifier) @variable

((identifier) @constant
  (#match? @constant "^[A-Z][A-Z0-9_]*$"))

((call
  function: (identifier) @constructor)
  (#match? @constructor "^[A-Z]"))

((call
  function: (identifier) @function)
  (#match? @function "^[a-z_]"))

((call
  function: (access
    attribute: (identifier) @function.method))
  (#match? @function.method "^[a-z_]"))

(call
  arguments: (argument
    label: (identifier) @label))

(lambda
  arguments: (argument
    name: (identifier) @variable.parameter))

(lambda
  arguments: (argument
    default: (_) @variable.parameter.default))

(lambda
  arguments: (argument
    ref: "&" @operator))

(operator_call
  operator: (identifier) @function.operator)

(access
  attribute: (identifier) @property)

"anim" @keyword
"block" @keyword
"else" @keyword
"for" @keyword
"if" @keyword
"in" @keyword
"import" @keyword
"let" @keyword
"mesh" @keyword
"operator" @keyword
"param" @keyword
"play" @keyword
"print" @keyword
"return" @keyword
"slide" @keyword
"var" @keyword
"while" @keyword

; "and", "or", "not"
(logical_op) @keyword

; "break", "continue"
(break_statement) @keyword
(continue_statement) @keyword

"&" @operator
"$" @operator
"=" @operator
"." @operator

"(" @punctuation.bracket
")" @punctuation.bracket
"[" @punctuation.bracket
"]" @punctuation.bracket
"{" @punctuation.bracket
"}" @punctuation.bracket

"," @punctuation.delimiter

(arithmetic_op) @operator
(comparison_op) @operator
(assignment_op) @operator
(append_op) @operator

(nil_literal) @constant

(string_literal) @string

(int_literal) @number
(float_literal) @number
(direction_literal) @number

(comment) @comment 

((comment)+ @comment.documentation
  (#match? @comment.documentation "^##.*"))
