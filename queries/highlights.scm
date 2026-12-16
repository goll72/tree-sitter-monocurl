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
  arguments: (argument_list
    (argument
      label: (identifier) @label)))

(lambda
  arguments: (argument_list
    (argument
      name: (identifier) @variable.parameter)))

(lambda
  arguments: (argument_list
    (argument
      default: (_) @variable.parameter.default)))

(lambda
  arguments: (argument_list
    (argument
      ref: "&" @operator)))

(operator_call
  operator: (identifier) @function.operator)

(access
  attribute: (identifier) @property @variable.other.member)

[
  "anim" 
  "block" 
  "in" 
  "import" 
  "mesh" 
  "operator" 
  "param" 
  "play" 
  "print" 
  "return" 
  "slide" 
] @keyword

[
  "else"
  "if"
] @keyword @keyword.control.conditional

[
  "let"
  "var"
] @keyword @keyword.storage.type

[
  "for" 
  "while"
] @keyword @keyword.control.repeat

[
  ; "and", "or", "not"
  (logical_op)

  ; "break", "continue"
  (break_statement)
  (continue_statement)
] @keyword

[
  "&"
  "$"
  "="
  "."

  (arithmetic_op)
  (comparison_op)
  (assignment_op)
  (append_op)
] @operator

[
  "("
  ")"
  "["
  "]"
  "{"
  "}"
] @punctuation.bracket
  
"," @punctuation.delimiter

(nil_literal) @constant @constant.builtin

[
  (string_literal)
  (multiline_string_literal)
] @string

[
  (int_literal)
  (float_literal)
  (direction_literal)
] @number @constant.numeric

(comment) @comment 

((comment)+ @comment.documentation
  (#match? @comment.documentation "^##.*"))
((comment)+ @comment.line.documentation
  (#match? @comment.line.documentation "^##.*"))
