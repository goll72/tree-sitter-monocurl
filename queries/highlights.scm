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
  attribute: (identifier) @property @variable.other.member)

"anim" @keyword
"block" @keyword
"else" @keyword @keyword.control.conditional
"if" @keyword @keyword.control.conditional
"in" @keyword
"import" @keyword
"mesh" @keyword
"operator" @keyword
"param" @keyword
"play" @keyword
"print" @keyword
"return" @keyword
"slide" @keyword

"let" @keyword @keyword.storage.type
"var" @keyword @keyword.storage.type

"for" @keyword @keyword.control.repeat
"while" @keyword @keyword.control.repeat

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

(nil_literal) @constant @constant.builtin

(string_literal) @string

(int_literal) @number @constant.numeric
(float_literal) @number @constant.numeric
(direction_literal) @number @constant.numeric

(comment) @comment 

((comment)+ @comment.documentation
  (#match? @comment.documentation "^##.*"))
((comment)+ @comment.line.documentation
  (#match? @comment.line.documentation "^##.*"))
